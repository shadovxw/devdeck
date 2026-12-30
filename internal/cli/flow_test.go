package cli

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestFlowCommands(t *testing.T) {
	began := time.Date(2026, 12, 30, 10, 0, 0, 0, time.UTC)
	run := func(state string) map[string]any {
		stepState := "ok"
		if state == "failed" {
			stepState = "failed"
		}
		return map[string]any{"id": "r1", "workspace": "acme", "flow": "check", "state": state, "started_at": began, "finished_at": began.Add(65 * time.Second), "steps": []map[string]any{
			{"seq": 0, "repo": "demo-api", "step": "test", "state": stepState, "reason": map[string]string{"failed": "exit code 1"}[state], "started_at": began, "finished_at": began.Add(12 * time.Second)},
			{"seq": 1, "repo": "demo-api", "step": "tell", "state": "skipped", "reason": "nothing failed", "on_failure": true},
		}}
	}
	tests := []struct {
		name  string
		args  string
		stdin string
		final string
		code  int
		posts []string
		out   []string
		err   string
	}{
		{name: "list", args: "list -w acme", code: exitOK, out: []string{"check  1      ok 2m00s ago  Check it", "can't run: step"}},
		{name: "run", args: "run check -w acme", final: "ok", code: exitOK, posts: []string{`run check {"confirm":false,"revision":"v1"}`}, out: []string{"demo-api  test  ok  12s", "check: ok in 1m05s"}},
		{name: "run in one repo", args: "run check -w acme --repo demo-api,demo-web", final: "ok", code: exitOK, posts: []string{`run check {"confirm":false,"repos":["demo-api","demo-web"],"revision":"v1"}`}},
		{name: "a failure shows its output", args: "run check -w acme", final: "failed", code: exitFail, posts: []string{`run check {"confirm":false,"revision":"v1"}`}, out: []string{"demo-api  test  failed  12s  exit code 1", "…\n      line 11\n", "line 30"}, err: "devdeck flow show r1"},
		{name: "asks before a step that writes", args: "run tidy -w acme", stdin: "n\n", code: exitFail, out: []string{"clean: go clean", "not run"}},
		{name: "runs it after a yes", args: "run tidy -w acme", stdin: "y\n", final: "ok", code: exitOK, posts: []string{`run tidy {"confirm":true,"revision":"v2"}`}},
		{name: "one that can't run", args: "run later -w acme", code: exitFail, err: "can't run: step"},
		{name: "an unknown one", args: "run nope -w acme", code: exitFail, err: `no flow "nope"`},
		{name: "runs", args: "runs check -w acme", final: "ok", code: exitOK, out: []string{"r1", "1m05s"}},
		{name: "show", args: "show r1", final: "failed", code: exitOK, out: []string{"check in acme: failed", "line 1\n", "line 30"}},
		{name: "cancel", args: "cancel r1", code: exitOK, posts: []string{"cancel r1"}, out: []string{"cancelled"}},
		{name: "no name", args: "run", code: exitUsage, err: "Usage"},
		{name: "an unknown command", args: "nope", code: exitUsage, err: `unknown flow command "nope"`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var posts []string
			mux := http.NewServeMux()
			mux.HandleFunc("GET /api/v1/workspaces/acme/flows", func(w http.ResponseWriter, _ *http.Request) {
				writeJSON(w, http.StatusOK, []map[string]any{
					{"name": "check", "description": "Check it", "steps": []any{map[string]any{"id": "test", "run": "go test"}}, "writes": []string{}, "revision": "v1", "last": run("ok")},
					{"name": "tidy", "steps": []any{map[string]any{"id": "look", "run": "git status"}, map[string]any{"id": "clean", "run": "go clean"}}, "writes": []string{"clean"}, "revision": "v2"},
					{"name": "later", "steps": []any{}, "writes": []string{}, "problem": "step \"a\" asks for approval"},
				})
			})
			mux.HandleFunc("POST /api/v1/workspaces/acme/flows/{flow}/run", func(w http.ResponseWriter, r *http.Request) {
				b, _ := io.ReadAll(r.Body)
				posts = append(posts, "run "+r.PathValue("flow")+" "+strings.TrimSpace(string(b)))
				writeJSON(w, http.StatusAccepted, map[string]any{"id": "r1"})
			})
			mux.HandleFunc("GET /api/v1/flow-runs", func(w http.ResponseWriter, r *http.Request) {
				if q := r.URL.Query(); q.Get("flow") != "check" || q.Get("workspace") != "acme" {
					t.Errorf("query = %v", q)
				}
				writeJSON(w, http.StatusOK, []any{run(tt.final)})
			})
			mux.HandleFunc("GET /api/v1/flow-runs/r1", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, http.StatusOK, run(tt.final)) })
			mux.HandleFunc("GET /api/v1/flow-runs/r1/steps/0/output", func(w http.ResponseWriter, _ *http.Request) {
				var b strings.Builder
				for i := range 30 {
					b.WriteString("line " + string("0123456789"[(i+1)/10]) + string("0123456789"[(i+1)%10]) + "\n")
				}
				writeJSON(w, http.StatusOK, map[string]string{"output": strings.ReplaceAll(b.String(), "line 0", "line ")})
			})
			mux.HandleFunc("POST /api/v1/flow-runs/r1/cancel", func(w http.ResponseWriter, _ *http.Request) {
				posts = append(posts, "cancel r1")
				w.WriteHeader(http.StatusNoContent)
			})
			srv := httptest.NewServer(mux)
			defer srv.Close()
			var out, errOut bytes.Buffer
			code := Run(t.Context(), append([]string{"flow"}, strings.Fields(tt.args)...), Env{
				Getenv: func(k string) string {
					return map[string]string{"DEVDECK_ADDR": strings.TrimPrefix(srv.URL, "http://")}[k]
				},
				Stdout: &out, Stderr: &errOut, Stdin: strings.NewReader(tt.stdin), Poll: time.Millisecond,
				Now: func() time.Time { return began.Add(2 * time.Minute) },
			})
			if code != tt.code || !slices.Equal(posts, tt.posts) || !strings.Contains(errOut.String(), tt.err) {
				t.Errorf("code %d, posts %q\nout: %s\nerr: %s", code, posts, out.String(), errOut.String())
			}
			for _, want := range tt.out {
				if !strings.Contains(out.String(), want) {
					t.Errorf("no %q in:\n%s", want, out.String())
				}
			}
			if strings.Contains(out.String(), "nothing failed") && !strings.HasPrefix(tt.args, "show") {
				t.Errorf("an on_failure step that wasn't needed is shown:\n%s", out.String())
			}
		})
	}
}
