package api

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/rs/zerolog"

	"github.com/shadovxw/devdeck/internal/doctor"
	"github.com/shadovxw/devdeck/internal/events"
	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk"
)

// fixServer serves one project, demo, whose api repo has an env example and no .env.
func fixServer(t *testing.T, change func(*Deps)) (*echo.Echo, string) {
	t.Helper()
	was := claudeProbe
	claudeProbe = func(context.Context) doctor.ClaudeConnector { return doctor.ClaudeConnector{ClaudeFound: true} }
	t.Cleanup(func() { claudeProbe = was })

	root := t.TempDir()
	repo, dir := filepath.Join(root, "code", "api"), filepath.Join(root, "workspaces")
	files := map[string]string{
		filepath.Join(repo, ".git", "HEAD"):              "ref: refs/heads/main\n",
		filepath.Join(repo, ".env.example"):              "PORT=8080\nAPI_KEY=\n",
		filepath.Join(dir, "demo", "workspace.yaml"):     "version: 1\nname: demo\nroot: " + filepath.ToSlash(filepath.Join(root, "code")) + "\nrepos:\n  - { id: api, path: api, type: go }\n",
		filepath.Join(dir, "demo", "stacks", "dev.yaml"): "version: 1\nname: dev\nservices:\n  - { id: api, repo: api, kind: go, cmd: ., port: 18080, env_file: .env }\n",
	}
	for path, text := range files {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	guard, err := NewGuard("127.0.0.1:7070", nil)
	if err != nil {
		t.Fatal(err)
	}
	bus, e := events.NewBus(), echo.New()
	d := Deps{Version: "test", Bus: bus, Guard: guard, Hub: NewHub(bus, guard.OriginHosts(), zerolog.Nop()), Plugins: sdk.NewRegistry(), Workspaces: &workspace.Manager{Dir: dir}}
	if change != nil {
		change(&d)
	}
	Register(e, d)
	return e, repo
}

func TestDoctorFixCreatesTheEnvFile(t *testing.T) {
	e, repo := fixServer(t, nil)
	const check = "stack:dev:api:env"
	fix := func(body map[string]any) (int, string) {
		rec := postJSON(e, http.MethodPost, "/api/v1/doctor/fix", body)
		return rec.Code, rec.Body.String()
	}

	for name, tc := range map[string]struct {
		body map[string]any
		want int
	}{
		"not confirmed":     {map[string]any{"workspace": "demo", "check": check}, http.StatusBadRequest},
		"no check":          {map[string]any{"workspace": "demo", "confirm": true}, http.StatusBadRequest},
		"no such workspace": {map[string]any{"workspace": "nope", "check": check, "confirm": true}, http.StatusNotFound},
		"no such stack":     {map[string]any{"workspace": "demo", "stack": "nope", "check": check, "confirm": true}, http.StatusNotFound},
		"nothing to fix":    {map[string]any{"workspace": "demo", "check": "repo:api", "confirm": true}, http.StatusConflict},
		"a command":         {map[string]any{"workspace": "demo", "check": "winget install --id X -e", "confirm": true}, http.StatusConflict},
	} {
		if code, body := fix(tc.body); code != tc.want {
			t.Errorf("%s = %d, want %d (%s)", name, code, tc.want, body)
		}
	}
	if _, err := os.Stat(filepath.Join(repo, ".env")); err == nil {
		t.Fatal("a refused fix made the file")
	}

	if code, body := fix(map[string]any{"workspace": "demo", "check": check, "values": map[string]string{"API_KEY": "typed"}, "confirm": true}); code != http.StatusNoContent || body != "" {
		t.Fatalf("fix = %d %s", code, body)
	}
	if got, _ := os.ReadFile(filepath.Join(repo, ".env")); string(got) != "PORT=8080\nAPI_KEY=typed\n" {
		t.Errorf(".env = %q", got)
	}
	rec := do(e, http.MethodGet, "/api/v1/doctor?workspace=demo")
	if strings.Contains(rec.Body.String(), "typed") {
		t.Error("the report repeats a value that was typed")
	}
}

func TestDoctorFixGoesOnOnceAndOneAtATime(t *testing.T) {
	started, finish := make(chan struct{}), make(chan struct{})
	e, _ := fixServer(t, func(d *Deps) {
		d.ConnectClaude = func(ctx context.Context, _ bool) error {
			close(started)
			<-finish
			return ctx.Err()
		}
	})
	body := map[string]any{"workspace": "demo", "check": "claude:connector", "confirm": true}
	first := make(chan int)
	go func() { first <- postJSON(e, http.MethodPost, "/api/v1/doctor/fix", body).Code }()
	<-started
	if rec := postJSON(e, http.MethodPost, "/api/v1/doctor/fix", body); rec.Code != http.StatusConflict {
		t.Errorf("a second one = %d %s", rec.Code, rec.Body)
	}
	close(finish)
	if code := <-first; code != http.StatusNoContent {
		t.Errorf("the first = %d", code)
	}
}

func TestClaudeCannotFix(t *testing.T) {
	e, repo := fixServer(t, nil)
	rec := callAPI(e, http.MethodPost, "/api/v1/doctor/fix", `{"workspace":"demo","check":"stack:dev:api:env","confirm":true}`, asClaude)
	if rec.Code != http.StatusForbidden {
		t.Errorf("the connector = %d %s", rec.Code, rec.Body)
	}
	if _, err := os.Stat(filepath.Join(repo, ".env")); err == nil {
		t.Error("the connector made the file")
	}
}

func TestDoctorWithoutAWorkspaceChecksTheBasics(t *testing.T) {
	e, _ := fixServer(t, nil)
	rec := do(e, http.MethodGet, "/api/v1/doctor")
	var rep doctor.Report
	if err := json.Unmarshal(rec.Body.Bytes(), &rep); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("doctor = %d %s", rec.Code, rec.Body)
	}
	seen := map[string]bool{}
	for _, c := range rep.Checks {
		seen[c.ID] = true
	}
	if !seen["tool:git"] || !seen["tool:docker"] || !seen["tool:gh"] || seen["claude:connector"] {
		t.Errorf("checks = %v", seen)
	}
}
