package flow

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/shadovxw/devdeck/internal/store"
	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk/proc"
)

// fake stands in for the programs: "ok", "fail", "missing", "slow" (ends by its timeout), "hang" (until
// it is stopped) and "say <words>".
type fake struct {
	mu      sync.Mutex
	ran     []string // "<repo folder> <command>", in the order they started
	now     int
	most    int           // how many ran at the same time
	started chan struct{} // told when a "hang" starts
}

func (f *fake) run(ctx context.Context, c proc.Cmd) (proc.Result, error) {
	f.mu.Lock()
	f.ran = append(f.ran, strings.TrimSpace(filepath.Base(c.Dir)+" "+c.Name+" "+strings.Join(c.Args, " ")))
	f.now++
	f.most = max(f.most, f.now)
	f.mu.Unlock()
	defer func() { f.mu.Lock(); f.now--; f.mu.Unlock() }()
	c.OnLine(proc.Stdout, "this is "+c.Name)
	switch c.Name {
	case "fail":
		return proc.Result{ExitCode: 3}, nil
	case "missing":
		return proc.Result{}, fmt.Errorf("start missing: %w", exec.ErrNotFound)
	case "slow":
		return proc.Result{}, proc.ErrTimeout
	case "hang":
		f.started <- struct{}{}
		<-ctx.Done()
		return proc.Result{}, ctx.Err()
	case "say":
		c.OnLine(proc.Stderr, strings.Join(c.Args, " "))
	}
	time.Sleep(5 * time.Millisecond)
	return proc.Result{}, nil
}

func setup(t *testing.T) (*Runner, *fake) {
	t.Helper()
	db, err := store.Open(t.Context(), filepath.Join(t.TempDir(), "state.db"))
	if err != nil {
		t.Fatal(err)
	}
	f := &fake{started: make(chan struct{}, 10)}
	r := New(db.DB)
	r.exec = f.run
	t.Cleanup(func() { r.Close(); _ = db.Close() })
	return r, f
}

// repos makes folders; "api:go.mod" also puts that file in it.
func repos(t *testing.T, names ...string) []Repo {
	t.Helper()
	root := t.TempDir()
	var out []Repo
	for _, n := range names {
		id, file, _ := strings.Cut(n, ":")
		dir := filepath.Join(root, id)
		if err := os.MkdirAll(dir, 0o750); err != nil {
			t.Fatal(err)
		}
		if file != "" {
			if err := os.WriteFile(filepath.Join(dir, file), nil, 0o600); err != nil {
				t.Fatal(err)
			}
		}
		out = append(out, Repo{ID: id, Dir: dir})
	}
	return out
}

func start(t *testing.T, r *Runner, f workspace.FlowFile, rs []Repo) Run {
	t.Helper()
	if f.Name == "" {
		f.Name = "check"
	}
	run, err := r.Start("demo", f, rs)
	if err != nil {
		t.Fatal(err)
	}
	return run
}

func wait(t *testing.T, r *Runner, id string) Run {
	t.Helper()
	for end := time.Now().Add(10 * time.Second); time.Now().Before(end); time.Sleep(2 * time.Millisecond) {
		run, err := r.Get(t.Context(), id)
		if err != nil {
			t.Fatal(err)
		}
		if run.FinishedAt != nil {
			return run
		}
	}
	t.Fatal("the run didn't end")
	return Run{}
}

// lines is each step as "repo/step state: reason".
func lines(run Run) []string {
	var out []string
	for _, s := range run.Steps {
		l := s.Repo + "/" + s.Step + " " + s.State
		if s.Reason != "" {
			l += ": " + s.Reason
		}
		out = append(out, l)
	}
	return out
}

func step(id, run string, needs ...string) workspace.Step {
	return workspace.Step{ID: id, Run: run, Needs: needs}
}

func TestRuns(t *testing.T) {
	inAPI := func(st workspace.Step) workspace.Step { st.Repo = "api"; return st }
	ifGo := func(st workspace.Step) workspace.Step { st.IfExists = "go.mod"; return st }
	short := step("a", "slow")
	short.Timeout = "90s"
	tests := []struct {
		name  string
		flow  workspace.FlowFile
		repos []string
		state string
		want  []string
	}{
		{"one repo", workspace.FlowFile{Steps: []workspace.Step{inAPI(step("a", "ok")), inAPI(step("b", "ok", "a"))}},
			[]string{"web", "api"}, StateOK, []string{"api/a ok", "api/b ok"}},
		{"every repo, and a step for one kind", workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{ifGo(step("vet", "ok")), step("test", "ok", "vet")}},
			[]string{"api:go.mod", "web"}, StateOK, []string{"api/vet ok", "api/test ok", "web/vet skipped: there is no go.mod in this repo", "web/test ok"}},
		{"a failure holds back only what needs it", workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("a", "fail"), step("b", "ok", "a"), step("c", "ok", "b"), step("d", "ok")}},
			[]string{"api"}, StateFailed, []string{"api/a failed: exit code 3", "api/b skipped: it needs a, which didn't pass", "api/c skipped: it needs b, which didn't pass", "api/d ok"}},
		{"on_failure after a failure", workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{ifGo(step("a", "fail"))}, OnFailure: []workspace.Step{step("tell", "ok")}},
			[]string{"api:go.mod", "web"}, StateFailed, []string{"api/a failed: exit code 3", "api/tell ok", "web/a skipped: there is no go.mod in this repo", "web/tell skipped: nothing failed"}},
		{"a program that isn't there", workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("a", "missing")}},
			[]string{"api"}, StateFailed, []string{"api/a failed: missing isn't installed or isn't on the PATH"}},
		{"too slow", workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{short}},
			[]string{"api"}, StateFailed, []string{"api/a failed: it took longer than 1m30s, so it was stopped"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, _ := setup(t)
			run := wait(t, r, start(t, r, tt.flow, repos(t, tt.repos...)).ID)
			if got := lines(run); run.State != tt.state || !slices.Equal(got, tt.want) {
				t.Errorf("%s\n%s\nwant %s\n%s", run.State, strings.Join(got, "\n"), tt.state, strings.Join(tt.want, "\n"))
			}
		})
	}
}

func TestAMissingFolderFails(t *testing.T) {
	r, f := setup(t)
	run := wait(t, r, start(t, r, workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("a", "ok")}}, []Repo{{ID: "gone", Dir: filepath.Join(t.TempDir(), "gone")}}).ID)
	if run.State != StateFailed || !strings.Contains(run.Steps[0].Reason, "isn't there") || len(f.ran) != 0 {
		t.Errorf("run = %+v, ran %v", run, f.ran)
	}
}

func TestOrderAndLimit(t *testing.T) {
	r, f := setup(t)
	flow := workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("last", "say last", "first"), step("first", "say first"), step("x", "ok"), step("y", "ok")}}
	wait(t, r, start(t, r, flow, repos(t, "a", "b", "c")).ID)
	if len(f.ran) != 12 || f.most != atOnce {
		t.Errorf("%d steps ran, %d at once", len(f.ran), f.most)
	}
	for _, repo := range []string{"a", "b", "c"} {
		if slices.Index(f.ran, repo+" say first") > slices.Index(f.ran, repo+" say last") {
			t.Errorf("wrong order: %v", f.ran)
		}
	}
}

func TestCancelAndClose(t *testing.T) {
	flow := workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("a", "hang"), step("b", "ok", "a")}, OnFailure: []workspace.Step{step("tell", "ok")}}
	tests := []struct {
		name  string
		stop  func(*Runner, string)
		state string
		why   string
	}{
		{"cancel", func(r *Runner, id string) { r.Cancel(id) }, StateCancelled, "the run was cancelled"},
		{"close", func(r *Runner, _ string) { r.Close() }, StateInterrupted, "devdeck was closed"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, f := setup(t)
			rs := repos(t, "api")
			id := start(t, r, flow, rs).ID
			<-f.started
			if _, err := r.Start("demo", workspace.FlowFile{Name: "check", ForEach: "repo", Steps: flow.Steps}, rs); !errors.Is(err, ErrRunning) {
				t.Errorf("a second run = %v", err)
			}
			// what it has printed can be read while it runs
			if out, err := r.Output(t.Context(), id, 0); err != nil || out != "this is hang\n" {
				t.Errorf("live output = %q, %v", out, err)
			}
			tt.stop(r, id)
			run := wait(t, r, id)
			want := []string{"api/a " + tt.state + ": " + tt.why, "api/b skipped: " + tt.why, "api/tell skipped: " + tt.why}
			if got := lines(run); run.State != tt.state || !slices.Equal(got, want) {
				t.Errorf("%s %q", run.State, got)
			}
			if out, err := r.Output(t.Context(), id, 0); err != nil || out != "this is hang\n" {
				t.Errorf("kept output = %q, %v", out, err)
			}
			if r.Cancel(id) {
				t.Error("a finished run was cancelled")
			}
		})
	}
}

func TestStartRefuses(t *testing.T) {
	r, _ := setup(t)
	for name, tt := range map[string]struct {
		step workspace.Step
		want string
	}{
		"an action":         {workspace.Step{ID: "a", Uses: "git.status"}, "plugin action git.status"},
		"an approval":       {workspace.Step{ID: "a", Run: "ok", Approval: true}, "asks for approval"},
		"a gate":            {workspace.Step{ID: "a", Run: "ok", Gate: "x == 0"}, "has a gate"},
		"retries":           {workspace.Step{ID: "a", Run: "ok", Retries: 2}, "asks for retries"},
		"an unknown repo":   {workspace.Step{ID: "a", Run: "ok", Repo: "nope"}, `"nope", which isn't in this project`},
		"a pipe in the run": {workspace.Step{ID: "a", Run: "ok | ok", Repo: "api"}, "needs a shell"},
	} {
		if _, err := r.Start("demo", workspace.FlowFile{Name: "check", Steps: []workspace.Step{tt.step}}, repos(t, "api")); !errors.Is(err, ErrRefused) || !strings.Contains(err.Error(), tt.want) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if _, err := r.Start("demo", workspace.FlowFile{Name: "check", ForEach: "repo", Steps: []workspace.Step{step("a", "ok")}}, nil); !errors.Is(err, errNoRepo) {
		t.Errorf("no repos: %v", err)
	}
	if runs, _ := r.List(t.Context(), "", "", 10); len(runs) != 0 {
		t.Errorf("a refused run was kept: %+v", runs)
	}
}

func TestOutputIsMaskedAndCut(t *testing.T) {
	const value = "not-a-real-value"
	t.Setenv("DEMO_TOKEN", value)
	r, _ := setup(t)
	id := start(t, r, workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("a", "say it is "+value+" here")}}, repos(t, "api")).ID
	wait(t, r, id)
	if out, _ := r.Output(t.Context(), id, 0); strings.Contains(out, value) || !strings.Contains(out, "it is *** here") {
		t.Errorf("output = %q", out)
	}

	o := newOutput()
	for i := range 5000 {
		o.add(fmt.Sprintf("line %d %s", i, strings.Repeat("x", 40)))
	}
	got := o.String()
	if !strings.HasPrefix(got, cutNote+"line ") || !strings.HasSuffix(got, "x\n") || !strings.Contains(got, "line 4999 ") || len(got) > maxOutput+len(cutNote) {
		t.Errorf("%d bytes, starts %.80q", len(got), got)
	}
}

func TestHistory(t *testing.T) {
	r, _ := setup(t)
	rs := repos(t, "api")
	a, b := workspace.FlowFile{Name: "a", ForEach: "repo", Steps: []workspace.Step{step("x", "ok")}}, workspace.FlowFile{Name: "b", ForEach: "repo", Steps: []workspace.Step{step("x", "fail")}}
	first := start(t, r, a, rs).ID
	wait(t, r, first)
	kept := start(t, r, b, rs).ID
	wait(t, r, kept)
	var last string
	for range keepRuns {
		last = start(t, r, a, rs).ID
		wait(t, r, last)
	}
	if _, err := r.Get(t.Context(), first); !errors.Is(err, ErrNotFound) {
		t.Errorf("the oldest run is still there: %v", err)
	}
	if _, err := r.Output(t.Context(), first, 0); !errors.Is(err, ErrNotFound) {
		t.Errorf("its steps are still there: %v", err)
	}
	if runs, err := r.List(t.Context(), "demo", "a", 100); err != nil || len(runs) != keepRuns || runs[0].ID != last {
		t.Errorf("%d runs of a, %v", len(runs), err)
	}
	latest, err := r.Latest(t.Context(), "demo")
	if err != nil || latest["a"].ID != last || latest["b"].ID != kept || latest["b"].State != StateFailed || *latest["b"].Steps[0].ExitCode != 3 {
		t.Errorf("latest = %+v, %v", latest, err)
	}
}

func TestInterruptClosesWhatWasLeftOpen(t *testing.T) {
	r, _ := setup(t)
	now := time.Now()
	run := Run{ID: "left", Workspace: "demo", Flow: "check", State: StateRunning, StartedAt: now, Steps: []StepRun{
		{Seq: 0, Repo: "api", Step: "a", State: StateOK}, {Seq: 1, Repo: "api", Step: "b", State: StateRunning}, {Seq: 2, Repo: "api", Step: "c", State: StateWaiting}}}
	if err := r.create(run); err != nil {
		t.Fatal(err)
	}
	if err := r.Interrupt(); err != nil {
		t.Fatal(err)
	}
	got, err := r.Get(t.Context(), "left")
	want := []string{"api/a ok", "api/b interrupted: devdeck was closed", "api/c skipped: devdeck was closed"}
	if err != nil || got.State != StateInterrupted || got.FinishedAt == nil || !slices.Equal(lines(got), want) {
		t.Errorf("%s %q %v", got.State, lines(got), err)
	}
}

// TestRealProgram runs this test program itself, so the engine and the real runner are tried together.
func TestRealProgram(t *testing.T) {
	r, _ := setup(t)
	r.exec = proc.Run
	run := wait(t, r, start(t, r, workspace.FlowFile{ForEach: "repo", Steps: []workspace.Step{step("a", `"`+os.Args[0]+`" -test.list=TestRealProgram`)}}, repos(t, "api")).ID)
	out, _ := r.Output(t.Context(), run.ID, 0)
	if run.State != StateOK || *run.Steps[0].ExitCode != 0 || !strings.Contains(out, "TestRealProgram") {
		t.Errorf("run = %+v, output %q", run, out)
	}
}
