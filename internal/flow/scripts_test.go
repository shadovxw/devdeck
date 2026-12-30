package flow

import (
	"context"
	"errors"
	"reflect"
	"strconv"
	"testing"
	"time"

	"github.com/shadovxw/devdeck/internal/gitx"
	"github.com/shadovxw/devdeck/internal/scripts"
)

// dirtyWeb is git where the repo in "web" has uncommitted changes.
type dirtyWeb struct{}

func (dirtyWeb) Work(_ context.Context, dir string) (gitx.Work, error) {
	w := gitx.Work{Branch: "main", Upstream: "origin/main"}
	if dir == "web" {
		w.Changed = 1
	}
	return w, nil
}
func (dirtyWeb) Run(context.Context, string, gitx.Operation) (string, error) { return "fetched", nil }

func TestScriptRunsSurviveARestart(t *testing.T) {
	r, _ := setup(t)
	store := ScriptHistory{DB: r.DB}
	newRunner := func() *scripts.Runner {
		return &scripts.Runner{Git: dirtyWeb{}, Store: store, Exec: func(_ context.Context, dir string, _ []string) (string, error) {
			if dir == "docs" {
				return "", errors.New("exit code 1: boom")
			}
			return "done", nil
		}}
	}
	rn := newRunner()
	s := scripts.Script{ID: "check", Title: "Check it", ForEach: "repo", Steps: []scripts.Step{{Git: scripts.GitFetch}, {Git: scripts.GitPull}, {Run: "make"}}}
	id := rn.Start("acme", s, []scripts.Repo{{ID: "api", Dir: "api"}, {ID: "web", Dir: "web"}, {ID: "docs", Dir: "docs"}}).ID
	var live scripts.Run
	for end := time.Now().Add(10 * time.Second); live.Finished == nil && time.Now().Before(end); time.Sleep(time.Millisecond) {
		live, _ = rn.Get(t.Context(), id)
	}
	if live.State != scripts.StateFailed || live.Repos[1].State != scripts.StateSkipped || live.Repos[2].Reason == "" {
		t.Fatalf("run = %+v", live)
	}

	after := newRunner()
	kept, err := after.Get(t.Context(), id)
	if err != nil || !reflect.DeepEqual(kept, live) {
		t.Errorf("after a restart (%v)\n got %+v\nwant %+v", err, kept, live)
	}
	if last, err := after.Latest(t.Context(), "acme"); err != nil || last["check"].ID != id {
		t.Errorf("latest = %+v, %v", last, err)
	}
	if last, err := after.Latest(t.Context(), "other"); err != nil || len(last) != 0 {
		t.Errorf("another project's = %+v, %v", last, err)
	}
	if _, err := after.Get(t.Context(), "nope"); !errors.Is(err, scripts.ErrNoRun) {
		t.Errorf("an unknown run = %v", err)
	}
}

func TestAnInterruptedScriptSaysWhere(t *testing.T) {
	r, _ := setup(t)
	h := ScriptHistory{DB: r.DB}
	step := func(state string) scripts.StepResult { return scripts.StepResult{Label: "make", State: state} }
	if err := h.Save(scripts.Run{ID: "s1", Workspace: "acme", Script: "all", State: scripts.StateRunning, Started: time.Now(), Repos: []scripts.RepoResult{
		{Repo: "api", State: scripts.StateOK, Steps: []scripts.StepResult{step("ok")}},
		{Repo: "web", State: scripts.StateRunning, Steps: []scripts.StepResult{step("ok"), step("running"), step("waiting")}},
		{Repo: "docs", State: scripts.StateWaiting, Steps: []scripts.StepResult{step("waiting")}},
	}}); err != nil {
		t.Fatal(err)
	}
	if err := r.Interrupt(); err != nil {
		t.Fatal(err)
	}
	run, err := h.Get(t.Context(), "s1")
	if err != nil || run.State != scripts.StateInterrupted || run.Finished == nil {
		t.Fatalf("run = %+v, %v", run, err)
	}
	for i, want := range []scripts.RepoResult{{State: "ok"}, {State: "interrupted", Reason: errClosed.Error()}, {State: "skipped", Reason: errClosed.Error()}} {
		if got := run.Repos[i]; got.State != want.State || got.Reason != want.Reason {
			t.Errorf("%s = %s %q, want %s %q", got.Repo, got.State, got.Reason, want.State, want.Reason)
		}
	}
}

func TestScriptsAndFlowsOfOneNameStayApart(t *testing.T) {
	r, _ := setup(t)
	h := ScriptHistory{DB: r.DB}
	now := time.Now()
	flowRun := Run{ID: "f1", Workspace: "acme", Flow: "lint", State: StateOK, StartedAt: now, FinishedAt: &now}
	if err := errors.Join(r.create(flowRun), r.finish(flowRun)); err != nil {
		t.Fatal(err)
	}
	for i := range keepRuns + 5 {
		if err := h.Save(scripts.Run{ID: "s" + strconv.Itoa(i), Workspace: "acme", Script: "lint", State: scripts.StateOK, Started: now, Finished: &now}); err != nil {
			t.Fatal(err)
		}
	}
	runs, err := r.List(t.Context(), "acme", "", 200)
	if err != nil || len(runs) != 1 || runs[0].ID != "f1" {
		t.Errorf("flow runs = %+v, %v", runs, err)
	}
	if last, err := r.Latest(t.Context(), "acme"); err != nil || last["lint"].ID != "f1" {
		t.Errorf("latest flow run = %+v, %v", last, err)
	}
	if _, err := r.Get(t.Context(), "s50"); !errors.Is(err, ErrNotFound) {
		t.Errorf("a script's run as a flow's = %v", err)
	}
	if _, err := h.Get(t.Context(), "f1"); !errors.Is(err, scripts.ErrNoRun) {
		t.Errorf("a flow's run as a script's = %v", err)
	}
	if _, err := h.Get(t.Context(), "s4"); !errors.Is(err, scripts.ErrNoRun) {
		t.Errorf("an old run is still kept: %v", err)
	}
	if _, err := h.Get(t.Context(), "s5"); err != nil {
		t.Errorf("the 50th run is gone: %v", err)
	}
}
