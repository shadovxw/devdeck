package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/rs/zerolog"

	"github.com/shadovxw/devdeck/internal/events"
	"github.com/shadovxw/devdeck/internal/supervisor"
	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk"
)

const goodWorkspace = "version: 1\nname: demo\nroot: ~/code\nrepos:\n  - id: api\n    path: api\n"

func workspaceServer(t *testing.T) *echo.Echo {
	t.Helper()
	return serverWith(t, &workspace.Manager{
		Dir:         filepath.Join(t.TempDir(), "workspaces"),
		ExamplesDir: "../../examples/workspaces",
		// every t.TempDir() of this test lives under the same parent
		ScanRoots: []string{filepath.Dir(t.TempDir())},
	})
}

func serverWith(t *testing.T, m *workspace.Manager, sup ...*supervisor.Supervisor) *echo.Echo {
	t.Helper()
	guard, err := NewGuard("127.0.0.1:7070", nil)
	if err != nil {
		t.Fatal(err)
	}
	bus := events.NewBus()
	e := echo.New()
	deps := Deps{
		Version: "test", Bus: bus, Guard: guard,
		Hub:        NewHub(bus, guard.OriginHosts(), zerolog.Nop()),
		Plugins:    sdk.NewRegistry(),
		Workspaces: m,
	}
	if len(sup) > 0 {
		deps.Supervisor = sup[0]
	}
	Register(e, deps)
	return e
}

func postJSON(h http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	var rdr *strings.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rdr = strings.NewReader(string(b))
	} else {
		rdr = strings.NewReader("")
	}
	req := httptest.NewRequest(method, path, rdr)
	req.Host = "127.0.0.1:7070"
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestWorkspaceRoutesNeedAManager(t *testing.T) {
	if rec := do(newTestServer(t), http.MethodGet, "/api/v1/workspaces"); rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404 when no manager is wired", rec.Code)
	}
}

func TestListAndGetWorkspaces(t *testing.T) {
	e := workspaceServer(t)

	rec := do(e, http.MethodGet, "/api/v1/workspaces")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	var list []workspace.Summary
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil || len(list) != 1 || list[0].ID != "acme-shop" {
		t.Fatalf("list = %+v (%v)", list, err)
	}

	rec = do(e, http.MethodGet, "/api/v1/workspaces/acme-shop")
	var d workspace.Detail
	if err := json.Unmarshal(rec.Body.Bytes(), &d); err != nil || rec.Code != http.StatusOK || len(d.Stacks) != 2 || d.Issues == nil {
		t.Fatalf("detail = %d %s", rec.Code, rec.Body)
	}

	for _, id := range []string{"nope", "..", "Bad"} {
		if rec := do(e, http.MethodGet, "/api/v1/workspaces/"+id); rec.Code != http.StatusNotFound {
			t.Errorf("GET %q = %d, want 404", id, rec.Code)
		}
	}
}

func TestValidateEndpoint(t *testing.T) {
	e := workspaceServer(t)

	rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/validate", validateRequest{Kind: "workspace", YAML: goodWorkspace})
	var ok validateResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &ok); err != nil || rec.Code != 200 || !ok.Valid || ok.Issues == nil {
		t.Fatalf("good: %d %s", rec.Code, rec.Body)
	}

	rec = postJSON(e, http.MethodPost, "/api/v1/workspaces/validate", validateRequest{Kind: "workspace", YAML: "version: 1\nname: demo\n"})
	var bad validateResponse
	_ = json.Unmarshal(rec.Body.Bytes(), &bad)
	if rec.Code != 200 || bad.Valid || len(bad.Issues) == 0 || bad.Issues[0].Line != 1 {
		t.Fatalf("bad: %d %s", rec.Code, rec.Body)
	}

	if rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/validate", validateRequest{Kind: "banana"}); rec.Code != 400 {
		t.Errorf("unknown kind = %d, want 400", rec.Code)
	}
}

func TestScanEndpoint(t *testing.T) {
	e := workspaceServer(t)
	root := t.TempDir()
	must(t, os.MkdirAll(filepath.Join(root, "api", ".git"), 0o755))

	rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/scan", scanRequest{Root: root})
	var res workspace.ScanResult
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != 200 || len(res.Repos) != 1 || res.Repos[0].ID != "api" {
		t.Fatalf("scan: %d %s", rec.Code, rec.Body)
	}

	// one repo on its own works too, with the folder around it as the root
	rec = postJSON(e, http.MethodPost, "/api/v1/workspaces/scan", scanRequest{Root: filepath.Join(root, "api")})
	var one workspace.ScanResult
	if err := json.Unmarshal(rec.Body.Bytes(), &one); err != nil || rec.Code != 200 || len(one.Repos) != 1 || one.Repos[0].Path != "api" || one.Root != res.Root {
		t.Fatalf("scan one repo: %d %s", rec.Code, rec.Body)
	}

	// each repo comes with how it could run, and a repo with nothing to run says so
	must(t, os.WriteFile(filepath.Join(root, "api", "package.json"), []byte(`{"scripts":{"dev":"node --port 4100"}}`), 0o600))
	must(t, os.MkdirAll(filepath.Join(root, "notes", ".git"), 0o755))
	rec = postJSON(e, http.MethodPost, "/api/v1/workspaces/scan", scanRequest{Root: root})
	var both scanResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &both); err != nil || len(both.Found) != 2 {
		t.Fatalf("found: %d %s", rec.Code, rec.Body)
	}
	if s := both.Found[0].Services; both.Found[0].Repo != "api" || len(s) != 1 || s[0].ID != "api" || s[0].Cmd != "npm run dev" || s[0].Port != 4100 || s[0].From.Port != "package.json" {
		t.Errorf("api = %+v", both.Found[0])
	}
	if n := both.Found[1]; n.Repo != "notes" || len(n.Services) != 0 || len(n.Notes) != 1 {
		t.Errorf("notes = %+v", n)
	}

	outside := filepath.VolumeName(root) + string(filepath.Separator) // the top of the disk is not an allowed scan root
	for body, want := range map[string]int{"": 400, "   ": 400, "relative/dir": 400, filepath.Join(root, "missing"): 422, outside: 422} {
		if rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/scan", scanRequest{Root: body}); rec.Code != want {
			t.Errorf("scan %q = %d, want %d (%s)", body, rec.Code, want, rec.Body)
		}
	}
}

func TestFoundEndpoint(t *testing.T) {
	e := workspaceServer(t)
	root := t.TempDir()
	must(t, os.MkdirAll(filepath.Join(root, "web"), 0o755))
	must(t, os.WriteFile(filepath.Join(root, "web", "package.json"), []byte(`{"scripts":{"dev":"node --port 4100"}}`), 0o600))
	yaml := "version: 1\nname: pair\nroot: '" + filepath.ToSlash(root) + "'\nrepos:\n  - id: web\n    path: web\n  - id: gone\n    path: gone\n"
	if rec := postJSON(e, http.MethodPost, "/api/v1/workspaces", createRequest{YAML: yaml}); rec.Code != http.StatusCreated {
		t.Fatalf("create: %d %s", rec.Code, rec.Body)
	}

	rec := do(e, http.MethodGet, "/api/v1/workspaces/pair/found")
	got := decode[[]foundRepo](t, rec.Body.Bytes())
	if len(got) != 2 || got[0].Repo != "web" || len(got[0].Services) != 1 || got[0].Services[0].Port != 4100 {
		t.Fatalf("found = %d %s", rec.Code, rec.Body)
	}
	// a repo that isn't on this computer is listed and says so, with lists the page can read
	if g := got[1]; g.Repo != "gone" || len(g.Notes) != 1 || g.Services == nil || g.Compose == nil || g.Setup == nil {
		t.Errorf("gone = %+v", g)
	}
	if rec := do(e, http.MethodGet, "/api/v1/workspaces/nope/found"); rec.Code != http.StatusNotFound {
		t.Errorf("unknown project = %d, want 404", rec.Code)
	}
}

func TestCreateWithAStack(t *testing.T) {
	e := workspaceServer(t)
	yaml := "version: 1\nname: pair\nroot: ~/code\nrepos:\n  - id: api\n    path: api\n"
	stack := func(repo string) string {
		return "version: 1\nname: dev\nservices:\n  - id: api\n    repo: " + repo + "\n    kind: node\n    cmd: npm run dev\n"
	}

	// a stack with an error saves neither file, so the name is still free
	rec := postJSON(e, http.MethodPost, "/api/v1/workspaces", createRequest{YAML: yaml, Stack: stack("ghost")})
	if rec.Code != http.StatusUnprocessableEntity || !strings.Contains(rec.Body.String(), "ghost") {
		t.Fatalf("bad stack: %d %s", rec.Code, rec.Body)
	}
	rec = postJSON(e, http.MethodPost, "/api/v1/workspaces", createRequest{YAML: yaml, Stack: stack("api")})
	var sum workspace.Summary
	if err := json.Unmarshal(rec.Body.Bytes(), &sum); err != nil || rec.Code != http.StatusCreated || sum.Stacks != 1 || sum.Errors != 0 {
		t.Fatalf("create: %d %s", rec.Code, rec.Body)
	}
}

func TestCreateEndpoint(t *testing.T) {
	e := workspaceServer(t)

	rec := postJSON(e, http.MethodPost, "/api/v1/workspaces", createRequest{YAML: goodWorkspace})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create = %d %s", rec.Code, rec.Body)
	}
	if rec := postJSON(e, http.MethodPost, "/api/v1/workspaces", createRequest{YAML: goodWorkspace}); rec.Code != http.StatusConflict {
		t.Errorf("second create = %d, want 409", rec.Code)
	}

	rec = postJSON(e, http.MethodPost, "/api/v1/workspaces", createRequest{YAML: "version: 1\nname: other\n"})
	var inv invalidResponse
	_ = json.Unmarshal(rec.Body.Bytes(), &inv)
	if rec.Code != http.StatusUnprocessableEntity || len(inv.Issues) == 0 {
		t.Errorf("invalid create = %d %s", rec.Code, rec.Body)
	}

	if rec := do(e, http.MethodGet, "/api/v1/workspaces/demo"); rec.Code != 200 {
		t.Errorf("created workspace isn't readable: %d", rec.Code)
	}
}

func TestWorkspaceBodyLimit(t *testing.T) {
	e := workspaceServer(t)
	big := strings.Repeat("a", 600*1024)
	if rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/validate", validateRequest{Kind: "workspace", YAML: big}); rec.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("oversized body = %d, want 413", rec.Code)
	}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
