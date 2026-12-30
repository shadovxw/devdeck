// Package detect reads a repo and suggests how to run it: its programs, their ports, and the
// databases and queues in its compose files (dev-plans/2026-12-30-next-level §3.2).
//
// It never runs anything and never changes a file. It reads only the files it names, inside the
// repo (a link that leads out of it is not followed), and never opens a .env. Every value says
// which file it came from, and what can't be told is left empty for the person to fill in.
package detect

import (
	"errors"
	"go/build"
	"go/parser"
	"go/token"
	"io"
	"io/fs"
	"os"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/shadovxw/devdeck/internal/workspace"
)

// maxFile is the biggest file worth reading: a manifest or a config is far smaller.
const maxFile = 1 << 20

// maxFolders stops a huge monorepo from producing an unusable list.
const maxFolders = 60

// Result is what was found in one repo. Its lists are never nil.
type Result struct {
	Services []Service `json:"services"`
	Compose  []Compose `json:"compose"`
	Setup    []Setup   `json:"setup"`
	// Notes say in words what was seen but not suggested, and why.
	Notes []string `json:"notes"`
}

// Service is a suggested service of a stack. Port is 0 when it isn't known: ask, don't guess.
type Service struct {
	workspace.Service
	From Sources `json:"from"`
	// UsualPort is offered when the port isn't known: the one its tool uses unless told otherwise.
	UsualPort int `json:"usual_port,omitempty"`
}

// Sources name the files the values came from.
type Sources struct {
	Cmd  string `json:"cmd"`
	Port string `json:"port,omitempty"`
}

// Compose is a compose file with the databases and queues to start from it.
type Compose struct {
	workspace.Compose
	// LeftOut are its other services, such as the repo's own code, which runs from source instead.
	LeftOut []string `json:"left_out"`
}

// Setup is a file to make before the first start: To, copied from From. Both are inside the repo.
type Setup struct {
	From string `json:"from"`
	To   string `json:"to"`
}

// Repo suggests how to run the repo in dir. id is the repo's id in the workspace; the ids of the
// suggested services start with it, so those of several repos can share a stack.
func Repo(id, dir string) (Result, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return Result{}, errors.New("that folder can't be read")
	}
	defer func() { _ = root.Close() }()
	return find(id, root.FS()), nil
}

// draft is a service before it has its id.
type draft struct {
	Service
	// part tells it apart from the repo's other services: its folder, its program, or both.
	part string
}

type finder struct {
	fsys     fs.FS
	repo     string
	drafts   []draft
	composes []composeFile
	res      Result
}

func find(id string, fsys fs.FS) Result {
	f := &finder{fsys: fsys, repo: id, res: Result{Services: []Service{}, Compose: []Compose{}, Setup: []Setup{}, Notes: []string{}}}
	folders := f.folders()
	for _, dir := range folders {
		f.readCompose(dir)
	}
	// The top folder goes last: whether its package.json only starts the others depends on them.
	for _, dir := range append(slices.Clone(folders[1:]), ".") {
		f.node(dir)
		f.golang(dir)
		f.python(dir)
		if f.exists(path.Join(dir, ".env.example")) && !f.exists(path.Join(dir, ".env")) {
			f.res.Setup = append(f.res.Setup, Setup{From: path.Join(dir, ".env.example"), To: path.Join(dir, ".env")})
		}
	}
	f.finish()
	return f.res
}

// single are folders that often hold one part of an app, next to the rest of it.
var single = []string{"web", "frontend", "client", "ui", "backend", "server", "api"}

// folders are the places looked in: the top, then each app of a monorepo, one level down.
func (f *finder) folders() []string {
	out := []string{"."}
	for _, parent := range []string{"apps", "services"} {
		for _, name := range f.subfolders(parent) {
			out = append(out, path.Join(parent, name))
		}
	}
	for _, name := range f.subfolders(".") {
		if slices.Contains(single, name) {
			out = append(out, name)
		}
	}
	if len(out) > maxFolders {
		f.note("Only the first " + strconv.Itoa(maxFolders) + " folders were looked at.")
		out = out[:maxFolders]
	}
	return out
}

// finish gives the services their ids, with the top folder's first.
func (f *finder) finish() {
	slices.SortStableFunc(f.drafts, func(a, b draft) int {
		switch {
		case (a.Dir == "") == (b.Dir == ""):
			return 0
		case a.Dir == "":
			return -1
		}
		return 1
	})
	used := map[string]bool{}
	for _, d := range f.drafts {
		id := f.repo
		if len(f.drafts) > 1 && d.part != "" && d.part != f.repo {
			id += "-" + d.part
		} else if used[id] {
			id += "-" + d.Kind
		}
		d.ID = workspace.UniqueID(workspace.SanitizeID(id, "service"), used)
		f.res.Services = append(f.res.Services, d.Service)
	}
	if len(f.res.Services) == 0 && len(f.res.Compose) == 0 && len(f.res.Notes) == 0 {
		f.note("Nothing devdeck knows how to run was found here.")
	}
}

// add keeps a service that runs in dir, with its port when it is known.
func (f *finder) add(dir, part, kind, cmd, cmdFrom string, port int, portFrom string) {
	if dir == "." {
		dir = ""
	}
	d := draft{part: part, Service: Service{
		Service: workspace.Service{Repo: f.repo, Kind: kind, Cmd: cmd, Dir: dir},
		From:    Sources{Cmd: cmdFrom},
	}}
	if port > 0 {
		d.Port, d.From.Port = port, portFrom
		// localhost, not 127.0.0.1: some dev servers (Vite) may listen on ::1 alone.
		d.Ready = &workspace.Ready{TCP: "localhost:" + strconv.Itoa(port)}
	}
	// Node tools read .env themselves, and in an order of their own (.env.local wins), so for them it
	// isn't named. One that is still to be made is: Health then says so, with what to copy.
	if kind != "node" && (f.exists(path.Join(dir, ".env")) || f.exists(path.Join(dir, ".env.example"))) {
		d.EnvFile = ".env"
	}
	f.drafts = append(f.drafts, d)
}

func (f *finder) note(s string) { f.res.Notes = append(f.res.Notes, s) }

// partOf names the services of a folder: "" for the top, else the folder's own name.
func partOf(dir string) string {
	if dir == "." {
		return ""
	}
	return path.Base(dir)
}

func (f *finder) exists(name string) bool {
	_, err := fs.Stat(f.fsys, name)
	return err == nil
}

// first is the first of names that exists in dir, or in the top folder: a monorepo keeps its
// lockfile there. "" when there is none.
func (f *finder) first(dir string, names ...string) string {
	for _, d := range []string{dir, "."} {
		for _, n := range names {
			if p := path.Join(d, n); f.exists(p) {
				return p
			}
		}
	}
	return ""
}

func (f *finder) read(name string) ([]byte, bool) {
	file, err := f.fsys.Open(name)
	if err != nil {
		return nil, false
	}
	defer func() { _ = file.Close() }()
	if st, err := file.Stat(); err != nil || !st.Mode().IsRegular() || st.Size() > maxFile {
		return nil, false
	}
	raw, err := io.ReadAll(io.LimitReader(file, maxFile))
	return raw, err == nil
}

func (f *finder) subfolders(dir string) []string {
	entries, err := fs.ReadDir(f.fsys, dir)
	if err != nil {
		return nil
	}
	var out []string
	for _, e := range entries {
		if n := e.Name(); e.IsDir() && !strings.HasPrefix(n, ".") && n != "node_modules" && n != "vendor" {
			out = append(out, n)
		}
	}
	return out
}

/* --- Go ------------------------------------------------------------------------------------ */

// golang suggests one service per program: package main in the folder itself, in cmd, or in cmd/*.
func (f *finder) golang(dir string) {
	own := f.exists(path.Join(dir, "go.mod"))
	if !own && !f.exists("go.mod") {
		return
	}
	type program struct{ name, pkg, in string }
	var found []program
	if f.isMain(dir) {
		found = append(found, program{"", ".", dir})
	}
	if cmd := path.Join(dir, "cmd"); f.exists(cmd) {
		if f.isMain(cmd) {
			found = append(found, program{"cmd", "./cmd", cmd})
		}
		for _, name := range f.subfolders(cmd) {
			if in := path.Join(cmd, name); f.isMain(in) {
				found = append(found, program{name, "./cmd/" + name, in})
			}
		}
	}
	if len(found) == 0 && own {
		f.note(path.Join(dir, "go.mod") + ": no program was found, at the top or in cmd.")
	}
	for _, p := range found {
		part, port, portFrom := partOf(dir), 0, ""
		if len(found) == 1 {
			port, portFrom = f.port(dir)
		} else if p.name != "" { // which of several programs a port belongs to can't be told
			part = strings.TrimPrefix(part+"-"+p.name, "-")
		}
		from := "package main at the top"
		if p.in != "." {
			from = "package main in " + p.in
		}
		f.add(dir, part, "go", p.pkg, from, port, portFrom)
	}
}

// isMain is whether the folder's Go files for this machine are package main. Tests and files a
// build tag keeps out (such as generators marked "ignore") don't count.
func (f *finder) isMain(dir string) bool {
	entries, err := fs.ReadDir(f.fsys, dir)
	if err != nil {
		return false
	}
	ctx := build.Default
	ctx.JoinPath = path.Join
	ctx.OpenFile = func(name string) (io.ReadCloser, error) { return f.fsys.Open(name) }
	for _, e := range entries {
		name := e.Name()
		if !e.Type().IsRegular() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		if ok, err := ctx.MatchFile(dir, name); err != nil || !ok {
			continue
		}
		src, ok := f.read(path.Join(dir, name))
		if !ok {
			continue
		}
		file, err := parser.ParseFile(token.NewFileSet(), name, src, parser.PackageClauseOnly)
		if err == nil {
			return file.Name.Name == "main"
		}
	}
	return false
}

/* --- Python -------------------------------------------------------------------------------- */

var (
	fastAPIApp = regexp.MustCompile(`(?m)^(\w+)\s*(?::\s*[\w.]+\s*)?=\s*(?:\w+\.)?FastAPI\(`)
	flaskApp   = regexp.MustCompile(`(?m)^[^#\n]*=\s*(?:\w+\.)?Flask\(`)
	// venvPythons are where a virtual environment keeps its Python, on Windows and elsewhere.
	venvPythons = []string{".venv/Scripts/python.exe", "venv/Scripts/python.exe", ".venv/bin/python", "venv/bin/python"}
	// pythonEntries are where a FastAPI or Flask app usually is.
	pythonEntries = []string{"main.py", "app.py", "server.py", "asgi.py", "wsgi.py", "app/main.py", "app/__init__.py"}
)

// python suggests Django's manage.py, else the first FastAPI or Flask app. These commands take the
// port as an argument, so it is always known: the one the repo names, else the framework's usual one.
func (f *finder) python(dir string) {
	run := "python "
	switch path.Base(f.first(dir, "uv.lock", "poetry.lock")) {
	case "uv.lock":
		run = "uv run python "
	case "poetry.lock":
		run = "poetry run python "
	default: // the packages may be in a virtual environment, which plain python doesn't look in
		for _, exe := range venvPythons {
			if f.exists(path.Join(dir, exe)) {
				run = exe + " "
				break
			}
		}
	}
	add := func(cmd, from string, usual int) {
		port, portFrom := f.port(dir)
		if port == 0 {
			for port = usual; f.taken(port); port++ {
			}
			portFrom = "the command"
		}
		f.add(dir, partOf(dir), "python", run+cmd+strconv.Itoa(port), from, port, portFrom)
	}

	if name := path.Join(dir, "manage.py"); f.contains(name, "django") {
		add("manage.py runserver ", name, 8000)
		return
	}
	for _, entry := range pythonEntries {
		name := path.Join(dir, entry)
		src, ok := f.read(name)
		if !ok {
			continue
		}
		module := strings.ReplaceAll(strings.TrimSuffix(strings.TrimSuffix(entry, ".py"), "/__init__"), "/", ".")
		if m := fastAPIApp.FindSubmatch(src); m != nil {
			add("-m uvicorn "+module+":"+string(m[1])+" --port ", name, 8000)
			return
		}
		if flaskApp.Match(src) {
			add("-m flask --app "+module+" run --port ", name, 5000)
			return
		}
	}
	for _, marker := range []string{"pyproject.toml", "requirements.txt"} {
		if name := path.Join(dir, marker); f.exists(name) {
			f.note(name + ": no Django, FastAPI or Flask app was found where they usually are.")
			return
		}
	}
}

func (f *finder) contains(name, text string) bool {
	raw, ok := f.read(name)
	return ok && strings.Contains(string(raw), text)
}

func (f *finder) taken(port int) bool {
	return slices.ContainsFunc(f.drafts, func(d draft) bool { return d.Port == port })
}
