package detect

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"go.yaml.in/yaml/v3"

	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk/proc"
)

const (
	mainGo  = "// Command x does x.\npackage main\n\nfunc main() {}\n"
	libGo   = "package lib\n"
	goMod   = "module example.com/demo\n"
	viteDev = `{"scripts":{"dev":"vite"}}`
	fastAPI = "from fastapi import FastAPI\n\napp = FastAPI(title=\"demo\")\n"
	django  = "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'demo.settings')\nfrom django.core.management import execute_from_command_line\n"
)

func files(m map[string]string) fstest.MapFS {
	out := fstest.MapFS{}
	for name, text := range m {
		out[name] = &fstest.MapFile{Data: []byte(text)}
	}
	return out
}

// line is a service in a few words: id, kind, folder, command, port, and where the last two came from.
func line(s Service) string {
	return fmt.Sprintf("%s|%s|%s|%s|%d|%s|%s", s.ID, s.Kind, s.Dir, s.Cmd, s.Port, s.From.Cmd, s.From.Port)
}

func TestServices(t *testing.T) {
	tests := []struct {
		name  string
		files map[string]string
		want  []string
	}{
		// Node
		{"npm by default", map[string]string{"package.json": `{"scripts":{"dev":"node dev.js","start":"node ."}}`},
			[]string{"demo|node||npm run dev|0|package.json|"}},
		{"start when there is no dev", map[string]string{"package.json": `{"scripts":{"start":"node ."}}`, "package-lock.json": "{}"},
			[]string{"demo|node||npm run start|0|package.json, package-lock.json|"}},
		{"pnpm by its lockfile", map[string]string{"package.json": viteDev, "pnpm-lock.yaml": ""},
			[]string{"demo|node||pnpm run dev|0|package.json, pnpm-lock.yaml|"}},
		{"yarn by its lockfile", map[string]string{"package.json": viteDev, "yarn.lock": ""},
			[]string{"demo|node||yarn run dev|0|package.json, yarn.lock|"}},
		{"a byte order mark in package.json", map[string]string{"package.json": "\ufeff" + viteDev},
			[]string{"demo|node||npm run dev|0|package.json|"}},
		{"a port in the script", map[string]string{"package.json": `{"scripts":{"dev":"vite --port 4100"}}`, "vite.config.ts": "export default { server: { port: 5174 } }"},
			[]string{"demo|node||npm run dev|4100|package.json|package.json"}},
		{"next's short flag", map[string]string{"package.json": `{"scripts":{"dev":"next dev --turbo -p 4000"}}`},
			[]string{"demo|node||npm run dev|4000|package.json|package.json"}},
		{"a script that starts two things has no one port", map[string]string{"package.json": `{"scripts":{"dev":"concurrently 'vite --port 4100' 'node api --port 4200'"}}`, ".env.example": "PORT=9000\n"},
			[]string{"demo|node||npm run dev|0|package.json|"}},
		{"vite's config", map[string]string{"package.json": viteDev, "vite.config.ts": "export default { server: { port: 5174 } }"},
			[]string{"demo|node||npm run dev|5174|package.json|vite.config.ts"}},
		{"vite takes no notice of PORT", map[string]string{"package.json": viteDev, ".env.example": "PORT=9000\n"},
			[]string{"demo|node||npm run dev|0|package.json|"}},
		{"a server's .env.example", map[string]string{"package.json": `{"scripts":{"dev":"node --watch server.js"}}`, ".env.example": "NAME=x\nPORT=3001 # the api\n"},
			[]string{"demo|node||npm run dev|3001|package.json|.env.example"}},

		// Go
		{"a program at the top", map[string]string{"go.mod": goMod, "main.go": mainGo, "main_test.go": "package main_test\n"},
			[]string{"demo|go||.|0|package main at the top|"}},
		{"one program in cmd, with its port", map[string]string{"go.mod": goMod, "cmd/server/main.go": mainGo, ".env.example": "HTTP_PORT=\"8090\"\n"},
			[]string{"demo|go||./cmd/server|8090|package main in cmd/server|.env.example"}},
		{"a service per program, and no port to share", map[string]string{"go.mod": goMod, "cmd/api/main.go": mainGo, "cmd/worker/main.go": mainGo, "cmd/internal/x.go": libGo, ".env.example": "PORT=8080\n"},
			[]string{"demo-api|go||./cmd/api|0|package main in cmd/api|", "demo-worker|go||./cmd/worker|0|package main in cmd/worker|"}},
		{"generators don't count", map[string]string{"go.mod": goMod, "gen.go": "//go:build ignore\n\n" + mainGo, "lib.go": libGo}, nil},
		{"go files without a module don't count", map[string]string{"main.go": mainGo}, nil},

		// Python
		{"django", map[string]string{"manage.py": django, "pyproject.toml": ""},
			[]string{"demo|python||python manage.py runserver 8000|8000|manage.py|the command"}},
		{"fastapi, with uv", map[string]string{"app/main.py": fastAPI, "uv.lock": ""},
			[]string{"demo|python||uv run python -m uvicorn app.main:app --port 8000|8000|app/main.py|the command"}},
		{"packages in a virtual environment", map[string]string{"main.py": fastAPI, ".venv/Scripts/python.exe": ""},
			[]string{"demo|python||.venv/Scripts/python.exe -m uvicorn main:app --port 8000|8000|main.py|the command"}},
		{"fastapi with a type and another name", map[string]string{"main.py": "import fastapi\napi: fastapi.FastAPI = fastapi.FastAPI()\n", "poetry.lock": ""},
			[]string{"demo|python||poetry run python -m uvicorn main:api --port 8000|8000|main.py|the command"}},
		{"flask, on the repo's own port", map[string]string{"app.py": "from flask import Flask\napp = Flask(__name__)\n", ".env.example": "PORT=5055\n"},
			[]string{"demo|python||python -m flask --app app run --port 5055|5055|app.py|.env.example"}},
		{"a flask factory", map[string]string{"app/__init__.py": "from flask import Flask\n\ndef create_app():\n    app = Flask(__name__)\n    return app\n"},
			[]string{"demo|python||python -m flask --app app run --port 5000|5000|app/__init__.py|the command"}},
		{"a python script is not a service", map[string]string{"main.py": "# app = FastAPI()\nprint('hi')\n", "requirements.txt": ""}, nil},

		// Ports from compose
		{"the container's port, when compose builds the code", map[string]string{"go.mod": goMod, "main.go": mainGo, "compose.yaml": "services:\n  app:\n    build: .\n    ports: [\"80:8080\"]\n"},
			[]string{"demo|go||.|8080|package main at the top|compose.yaml"}},
		{"nothing, when compose and .env.example disagree", map[string]string{"go.mod": goMod, "main.go": mainGo, ".env.example": "PORT=9000\n", "compose.yaml": "services:\n  app:\n    build: { context: . }\n    ports: [{ target: 8080, published: 80 }]\n"},
			[]string{"demo|go||.|0|package main at the top|"}},

		// Monorepos
		{"each app, and not the top script that starts them", map[string]string{
			"package.json": `{"workspaces":["apps/*"],"scripts":{"dev":"turbo run dev"}}`, "pnpm-lock.yaml": "",
			"apps/web/package.json": viteDev, "apps/web/vite.config.js": "export default { server: { port: 5180 } }",
			"apps/docs/package.json": `{"scripts":{"build":"x"}}`,
			"services/api/go.mod":    goMod, "services/api/cmd/server/main.go": mainGo, "services/api/.env.example": "PORT=8080\n",
		}, []string{
			"demo-web|node|apps/web|pnpm run dev|5180|apps/web/package.json, pnpm-lock.yaml|apps/web/vite.config.js",
			"demo-api|go|services/api|./cmd/server|8080|package main in services/api/cmd/server|services/api/.env.example",
		}},
		{"services in one go module", map[string]string{"go.mod": goMod, "services/a/main.go": mainGo, "services/b/main.go": mainGo},
			[]string{"demo-a|go|services/a|.|0|package main in services/a|", "demo-b|go|services/b|.|0|package main in services/b|"}},
		{"a backend at the top with its page in web", map[string]string{"go.mod": goMod, "cmd/demo/main.go": mainGo, "web/package.json": viteDev, "web/package-lock.json": ""},
			[]string{"demo|go||./cmd/demo|0|package main in cmd/demo|", "demo-web|node|web|npm run dev|0|web/package.json, web/package-lock.json|"}},
		{"a top app that is not a monorepo stays", map[string]string{"package.json": viteDev, "server/package.json": `{"scripts":{"start":"node ."}}`},
			[]string{"demo|node||npm run dev|0|package.json|", "demo-server|node|server|npm run start|0|server/package.json|"}},
		{"two kinds at the top", map[string]string{"package.json": viteDev, "go.mod": goMod, "main.go": mainGo},
			[]string{"demo|node||npm run dev|0|package.json|", "demo-go|go||.|0|package main at the top|"}},
		{"two python apps don't share a port", map[string]string{"services/a/main.py": fastAPI, "services/b/main.py": fastAPI},
			[]string{"demo-a|python|services/a|python -m uvicorn main:app --port 8000|8000|services/a/main.py|the command", "demo-b|python|services/b|python -m uvicorn main:app --port 8001|8001|services/b/main.py|the command"}},
		{"installed packages are not apps", map[string]string{"apps/node_modules/package.json": viteDev, "apps/.cache/package.json": viteDev}, nil},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			res := find("demo", files(tc.files))
			var got []string
			for _, s := range res.Services {
				got = append(got, line(s))
			}
			if !slices.Equal(got, tc.want) {
				t.Errorf("got\n  %s\nwant\n  %s", strings.Join(got, "\n  "), strings.Join(tc.want, "\n  "))
			}
			if len(got) == 0 && len(res.Notes) == 0 {
				t.Error("found nothing and said nothing")
			}
			startable(t, res)
		})
	}
}

// startable checks that what is suggested is a stack devdeck accepts, with commands it can split.
func startable(t *testing.T, res Result) {
	t.Helper()
	if len(res.Services)+len(res.Compose) == 0 {
		return
	}
	st := workspace.StackFile{Version: 1, Name: "all"}
	for _, s := range res.Services {
		st.Services = append(st.Services, s.Service)
		if _, err := proc.SplitCommand(s.Cmd); err != nil {
			t.Errorf("cmd %q: %v", s.Cmd, err)
		}
		if (s.Port > 0) != (s.Ready != nil && s.Ready.TCP == fmt.Sprintf("localhost:%d", s.Port)) {
			t.Errorf("%s: port %d, ready %+v", s.ID, s.Port, s.Ready)
		}
	}
	for _, c := range res.Compose {
		st.Compose = append(st.Compose, c.Compose)
	}
	text, err := yaml.Marshal(st)
	if err != nil {
		t.Fatal(err)
	}
	if issues := workspace.Check(workspace.KindStack, "all.yaml", text, map[string]bool{"demo": true}, workspace.Options{}); len(issues) > 0 {
		t.Errorf("not a valid stack: %+v\n%s", issues, text)
	}
}

func TestCompose(t *testing.T) {
	res := find("demo", files(map[string]string{
		"docker-compose.yml": "services: { ignored: { image: redis } }\n",
		"compose.yaml": `services:
  db: { image: "postgres:16", ports: ["5433:5432"] }
  cache: { image: docker.io/library/redis:7 }
  events: { image: "example.com/mirror/rabbitmq:3-management@sha256:0" }
  events-ui: { image: provectuslabs/kafka-ui }
  app: { build: . }
`,
	}))
	if len(res.Compose) != 1 {
		t.Fatalf("compose = %+v", res.Compose)
	}
	c := res.Compose[0]
	if c.Repo != "demo" || c.File != "compose.yaml" || !slices.Equal(c.Services, []string{"cache", "db", "events"}) || !slices.Equal(c.LeftOut, []string{"app", "events-ui"}) {
		t.Errorf("compose = %+v", c)
	}
	startable(t, res)

	res = find("demo", files(map[string]string{"compose.yml": "services: { app: { build: . } }\n"}))
	if len(res.Compose) != 0 || len(res.Notes) != 1 || !strings.Contains(res.Notes[0], "app") {
		t.Errorf("only the app: %+v", res)
	}
}

func TestEnvFile(t *testing.T) {
	res := find("demo", files(map[string]string{
		"go.mod": goMod, "main.go": mainGo, ".env.example": "A=1\n", // still to be made: Health says how
		"web/package.json": viteDev, "web/.env": "B=1\n",
		"services/a/main.py": fastAPI, "services/a/.env": "C=1\n",
		"services/b/main.py": fastAPI,
	}))
	got := map[string]string{}
	for _, s := range res.Services {
		got[s.ID] = s.EnvFile
	}
	want := map[string]string{"demo": ".env", "demo-web": "", "demo-a": ".env", "demo-b": ""}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("env files = %v, want %v", got, want)
	}
}

func TestUsualPort(t *testing.T) {
	for text, want := range map[string]int{
		viteDev:                                  5173,
		`{"scripts":{"dev":"vite --port 4100"}}`: 0, // known, so nothing to offer
		`{"scripts":{"start":"vite preview"}}`:   0,
		`{"scripts":{"dev":"node ."}}`:           0,
	} {
		if s := find("demo", files(map[string]string{"package.json": text})).Services; len(s) != 1 || s[0].UsualPort != want {
			t.Errorf("%s: %+v, want %d", text, s, want)
		}
	}
}

func TestSetup(t *testing.T) {
	res := find("demo", files(map[string]string{
		".env.example": "A=1\n", ".env": "A=2\n", // made already
		"apps/web/.env.example": "B=1\n",
	}))
	if want := []Setup{{From: "apps/web/.env.example", To: "apps/web/.env"}}; !slices.Equal(res.Setup, want) {
		t.Errorf("setup = %+v, want %+v", res.Setup, want)
	}
}

func TestNotes(t *testing.T) {
	tests := []struct {
		name  string
		files map[string]string
		want  string
	}{
		{"nothing known", map[string]string{"README.md": "hi"}, "Nothing devdeck knows"},
		{"no script", map[string]string{"package.json": `{"scripts":{"build":"tsc"}}`}, "no dev or start script"},
		{"bad json", map[string]string{"package.json": `{`}, "couldn't be read as JSON"},
		{"bad yaml", map[string]string{"compose.yaml": "services: ["}, "couldn't be read as YAML"},
		{"a go library", map[string]string{"go.mod": goMod, "lib.go": libGo}, "no program was found"},
		{"a python library", map[string]string{"pyproject.toml": ""}, "no Django, FastAPI or Flask"},
		{"a monorepo's top script", map[string]string{"package.json": `{"scripts":{"dev":"turbo dev"}}`, "pnpm-workspace.yaml": "", "apps/web/package.json": viteDev}, "left out"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := strings.Join(find("demo", files(tc.files)).Notes, "\n"); !strings.Contains(got, tc.want) {
				t.Errorf("notes = %q, want %q in them", got, tc.want)
			}
		})
	}
}

func TestVitePort(t *testing.T) {
	tests := []struct {
		name, src string
		want      int
	}{
		{"last, with no comma", "defineConfig({\n  server: {\n    host: '127.0.0.1',\n    port: 5174\n  },\n})", 5174},
		{"not the proxy's or hmr's", "({ server: { proxy: { '/api': { port: 7070 } }, hmr: { port: 24678 } } })", 0},
		{"after a proxy", "({ server: { proxy: { '/api': 'http://127.0.0.1:7070' }, port: 5174, strictPort: true } })", 5174},
		{"not the preview's", "({ preview: { port: 4173 } })", 0},
		{"another block called server", "({ server: { port: 5174 }, test: { server: { deps: {} } } })", 5174},
		{"not a comment's", "({ server: { // port: 1111,\n /* port: 2222, */ port: 5174 } })", 5174},
		{"a brace in a string", "({ server: { host: '}', port: 5174 } })", 5174},
		{"an expression", "({ server: { port: Number(process.env.PORT) || 3000 } })", 0},
		{"a sum", "({ server: { port: 3000 + offset } })", 0},
		{"two that differ", "x ? { server: { port: 3000 } } : { server: { port: 4000 } }", 0},
		{"text cut short", "({ server: { port: 5174, host: '", 5174},
		{"a comment never closed", "({ server: { port: 5174, /* ", 5174},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := vitePort(tc.src); got != tc.want {
				t.Errorf("vitePort = %d, want %d", got, tc.want)
			}
		})
	}
}

// The real entry point: a folder on disk, whose .env and whose links out of it stay unread.
func TestRepoReadsOnlyTheRepo(t *testing.T) {
	outside, dir := t.TempDir(), t.TempDir()
	write := func(path, text string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write(filepath.Join(dir, "package.json"), `{"scripts":{"dev":"node ."}}`)
	write(filepath.Join(dir, ".env"), "PORT=6123\nTOKEN=not-for-anyone\n")
	write(filepath.Join(outside, "go.mod"), goMod)
	write(filepath.Join(outside, "main.go"), mainGo)
	for _, n := range []string{"go.mod", "main.go"} {
		if err := os.Symlink(filepath.Join(outside, n), filepath.Join(dir, n)); err != nil {
			t.Logf("no links on this machine: %v", err) // Windows without developer mode
		}
	}

	res, err := Repo("demo", dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Services) != 1 || res.Services[0].Kind != "node" || res.Services[0].Port != 0 {
		t.Errorf("services = %+v", res.Services)
	}
	raw, err := json.Marshal(res)
	if err != nil {
		t.Fatal(err)
	}
	if s := string(raw); strings.Contains(s, "6123") || strings.Contains(s, "not-for-anyone") || strings.Contains(s, "null") {
		t.Errorf("a value of .env, or a missing list, got out: %s", s)
	}

	if _, err := Repo("demo", filepath.Join(dir, "nope")); err == nil {
		t.Error("a missing folder should be an error")
	}
	if empty, _ := Repo("demo", t.TempDir()); reflect.DeepEqual(empty, Result{}) {
		t.Error("an empty folder should say that nothing was found")
	}
}
