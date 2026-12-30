package api

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/shadovxw/devdeck/internal/flow"
	"github.com/shadovxw/devdeck/internal/store"
	"github.com/shadovxw/devdeck/internal/workspace"
)

// flowsFixture is a project "acme" with two repos and three flows, whose commands run this test program.
func flowsFixture(t *testing.T) (*echo.Echo, string) {
	t.Helper()
	dir := t.TempDir()
	for _, d := range []string{"api", "web"} {
		if err := os.MkdirAll(filepath.Join(dir, "code", d), 0o750); err != nil {
			t.Fatal(err)
		}
	}
	m := &workspace.Manager{Dir: filepath.Join(dir, "workspaces"), ExamplesDir: "../../examples/workspaces"}
	if _, issues, err := m.Create("version: 1\nname: acme\nroot: " + filepath.ToSlash(filepath.Join(dir, "code")) + "\nrepos:\n  - id: api\n    path: api\n  - id: web\n    path: web\n"); err != nil {
		t.Fatalf("create: %v %v", err, issues)
	}
	flows := filepath.Join(m.Dir, "acme", "flows")
	if err := os.MkdirAll(flows, 0o750); err != nil {
		t.Fatal(err)
	}
	cmd := `    run: '"` + os.Args[0] + `" -test.list=TestFlowsRun'` + "\n"
	for name, text := range map[string]string{
		"check":  "for_each: repo\nsteps:\n  - id: a\n" + cmd + "    writes: false\n",
		"tidy":   "steps:\n  - id: a\n" + cmd + "    repo: api\n",
		"action": "steps:\n  - id: a\n    uses: git.status\n",
	} {
		if err := os.WriteFile(filepath.Join(flows, name+".yaml"), []byte("version: 1\nname: "+name+"\n"+text), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	db, err := store.Open(t.Context(), filepath.Join(dir, "state.db"))
	if err != nil {
		t.Fatal(err)
	}
	runner := flow.New(db.DB)
	t.Cleanup(func() { runner.Close(); _ = db.Close() })
	e := echo.New()
	registerFlows(e.Group("/api/v1"), m, runner)
	return e, flows
}

func flowRows(t *testing.T, e *echo.Echo, ws string) map[string]flowRow {
	t.Helper()
	rec := do(e, http.MethodGet, "/api/v1/workspaces/"+ws+"/flows")
	if rec.Code != http.StatusOK {
		t.Fatalf("list = %d %s", rec.Code, rec.Body)
	}
	out := map[string]flowRow{}
	for _, r := range decode[[]flowRow](t, rec.Body.Bytes()) {
		out[r.Name] = r
	}
	return out
}

func TestFlowsRun(t *testing.T) {
	e, _ := flowsFixture(t)
	rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/acme/flows/check/run", map[string]any{})
	if rec.Code != http.StatusAccepted {
		t.Fatalf("run = %d %s", rec.Code, rec.Body)
	}
	run := decode[flow.Run](t, rec.Body.Bytes())
	for end := time.Now().Add(20 * time.Second); run.FinishedAt == nil && time.Now().Before(end); time.Sleep(10 * time.Millisecond) {
		run = decode[flow.Run](t, do(e, http.MethodGet, "/api/v1/flow-runs/"+run.ID).Body.Bytes())
	}
	if run.State != flow.StateOK || len(run.Steps) != 2 || run.Steps[1].Repo != "web" {
		t.Fatalf("run = %+v", run)
	}
	if rec := do(e, http.MethodGet, "/api/v1/flow-runs/"+run.ID+"/steps/1/output"); !strings.Contains(rec.Body.String(), "TestFlowsRun") {
		t.Errorf("output = %d %s", rec.Code, rec.Body)
	}
	if last := flowRows(t, e, "acme")["check"].Last; last == nil || last.ID != run.ID {
		t.Errorf("last run = %+v", last)
	}
	if runs := decode[[]flow.Run](t, do(e, http.MethodGet, "/api/v1/flow-runs?workspace=acme&flow=check").Body.Bytes()); len(runs) != 1 {
		t.Errorf("runs = %+v", runs)
	}
	if runs := decode[[]flow.Run](t, do(e, http.MethodGet, "/api/v1/flow-runs?workspace=other").Body.Bytes()); len(runs) != 0 {
		t.Errorf("another project's runs = %+v", runs)
	}
	if rec := postJSON(e, http.MethodPost, "/api/v1/flow-runs/"+run.ID+"/cancel", nil); rec.Code != http.StatusConflict {
		t.Errorf("cancel after the end = %d %s", rec.Code, rec.Body)
	}

	rec = postJSON(e, http.MethodPost, "/api/v1/workspaces/acme/flows/check/run", map[string]any{"repos": []string{"web"}})
	if run := decode[flow.Run](t, rec.Body.Bytes()); rec.Code != http.StatusAccepted || len(run.Steps) != 1 || run.Steps[0].Repo != "web" {
		t.Errorf("one repo = %d %s", rec.Code, rec.Body)
	}
}

func TestAFlowThatWritesNeedsAYesForWhatWasShown(t *testing.T) {
	e, dir := flowsFixture(t)
	post := func(body map[string]any) int {
		return postJSON(e, http.MethodPost, "/api/v1/workspaces/acme/flows/tidy/run", body).Code
	}
	row := flowRows(t, e, "acme")["tidy"]
	if len(row.Writes) != 1 || row.Writes[0] != "a" {
		t.Errorf("writes = %v", row.Writes)
	}
	if got := post(map[string]any{}); got != http.StatusBadRequest {
		t.Errorf("without a yes = %d", got)
	}
	if got := post(map[string]any{"confirm": true}); got != http.StatusBadRequest {
		t.Errorf("without the revision = %d", got)
	}
	file := filepath.Join(dir, "tidy.yaml")
	text, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, append(text, "    timeout: 5m\n"...), 0o600); err != nil {
		t.Fatal(err)
	}
	if got := post(map[string]any{"confirm": true, "revision": row.Revision}); got != http.StatusConflict {
		t.Errorf("after the file changed = %d", got)
	}
	if got := post(map[string]any{"confirm": true, "revision": flowRows(t, e, "acme")["tidy"].Revision}); got != http.StatusAccepted {
		t.Errorf("with a yes = %d", got)
	}
}

func TestFlowRefusals(t *testing.T) {
	e, _ := flowsFixture(t)
	for _, tt := range []struct {
		name, path string
		body       map[string]any
		code       int
		want       string
	}{
		{"an unknown flow", "/workspaces/acme/flows/nope/run", nil, http.StatusNotFound, "no such flow"},
		{"an unknown project", "/workspaces/nope/flows/check/run", nil, http.StatusNotFound, "no such project"},
		{"an example", "/workspaces/acme-shop/flows/pre-pr-check/run", nil, http.StatusUnprocessableEntity, "example projects"},
		{"an action", "/workspaces/acme/flows/action/run", nil, http.StatusUnprocessableEntity, "can't do yet"},
		{"an unknown repo", "/workspaces/acme/flows/check/run", map[string]any{"repos": []string{"nope"}}, http.StatusUnprocessableEntity, `no repo \"nope\"`},
		{"an unknown run", "/flow-runs/nope/cancel", nil, http.StatusNotFound, "no such run"},
	} {
		if rec := postJSON(e, http.MethodPost, "/api/v1"+tt.path, tt.body); rec.Code != tt.code || !strings.Contains(rec.Body.String(), tt.want) {
			t.Errorf("%s = %d %s", tt.name, rec.Code, rec.Body)
		}
	}
	for _, path := range []string{"/flow-runs/nope", "/flow-runs/nope/steps/0/output", "/flow-runs/nope/steps/x/output"} {
		if rec := do(e, http.MethodGet, "/api/v1"+path); rec.Code != http.StatusNotFound {
			t.Errorf("%s = %d", path, rec.Code)
		}
	}
	if p := flowRows(t, e, "acme-shop")["pre-pr-check"].Problem; !strings.Contains(p, "example projects") {
		t.Errorf("the example's problem = %q", p)
	}
}
