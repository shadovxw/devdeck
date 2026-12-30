package doctor

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/shadovxw/devdeck/internal/demo"
	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/sdk"
)

func TestEmptyKeys(t *testing.T) {
	text := "# comment\nPORT=8080\nAPI_KEY=\r\nexport TOKEN=''\nNAME=\"\"\nURL=   # where it is\nAPI_KEY=\n#OFF=\nnot a line\nSPACED = \n"
	if got, want := emptyKeys(text), []string{"API_KEY", "TOKEN", "NAME", "URL", "SPACED"}; !slices.Equal(got, want) {
		t.Errorf("emptyKeys = %v, want %v", got, want)
	}
}

func TestFillEnv(t *testing.T) {
	const text = "PORT=8080\r\nA=\r\n# note\nB=''  # what for\nC=\n"
	tests := []struct {
		name   string
		values map[string]string
		want   string
	}{
		{"nothing typed leaves the text as it is", nil, text},
		{"line ends and comments stay", map[string]string{"A": "one", "B": "two"}, "PORT=8080\r\nA=one\r\n# note\nB=two # what for\nC=\n"},
		{"special characters are quoted", map[string]string{"C": "a b#c$d"}, "PORT=8080\r\nA=\r\n# note\nB=''  # what for\nC='a b#c$d'\n"},
		{"a quote inside", map[string]string{"C": "it's"}, "PORT=8080\r\nA=\r\n# note\nB=''  # what for\nC=\"it's\"\n"},
		{"a value that is set isn't changed", map[string]string{"PORT": "1"}, text},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := fillEnv(text, tc.values)
			if err != nil || got != tc.want {
				t.Errorf("fillEnv = %q, %v; want %q", got, err, tc.want)
			}
		})
	}
	if _, err := fillEnv(text, map[string]string{"C": `it's $5`}); err == nil || strings.Contains(err.Error(), "$5") {
		t.Errorf("a value that can't be written = %v, want an error without the value", err)
	}
}

// fixInput is the project of the other tests, with api's .env missing and an example beside it.
func fixInput(t *testing.T, f *fake, example string) (Input, string) {
	t.Helper()
	root, w, stacks := project(t)
	api := filepath.Join(root, "api")
	must(t, os.Remove(filepath.Join(api, ".env")))
	must(t, os.WriteFile(filepath.Join(api, ".env.example"), []byte(example), 0o600))
	return Input{Name: "demo", Workspace: w, Stacks: stacks, Root: root, Probes: f.probes(), Fixers: &Fixers{}}, api
}

func TestCreateEnvFromItsExample(t *testing.T) {
	f := newFake()
	in, api := fixInput(t, f, "PORT=8080\nAPI_KEY=\n")
	const id = "stack:full:api:env"

	c := find(t, run(t, in, f), id)
	if c.Action == nil || c.Action.Label != "Create .env" || len(c.Action.Fields) != 1 || c.Action.Fields[0].Name != "API_KEY" || !c.Action.Fields[0].Secret {
		t.Fatalf("action = %+v", c.Action)
	}
	if err := Fix(t.Context(), in, id, map[string]string{"PORT": "1"}); err == nil {
		t.Error("a value the fix didn't ask for was accepted")
	}
	if err := Fix(t.Context(), in, id, map[string]string{"API_KEY": "a\nEVIL=1"}); err == nil || strings.Contains(err.Error(), "EVIL") {
		t.Errorf("a value of two lines = %v, want an error without the value", err)
	}
	must(t, Fix(t.Context(), in, id, map[string]string{"API_KEY": "typed here"}))

	got, err := os.ReadFile(filepath.Join(api, ".env"))
	must(t, err)
	if string(got) != "PORT=8080\nAPI_KEY='typed here'\n" {
		t.Errorf(".env = %q", got)
	}
	if c := find(t, run(t, in, f), id); c.Status != OK || c.Action != nil {
		t.Errorf("after the fix: %+v", c)
	}
	// the check is run again first, so an old page can't make the fix twice
	if err := Fix(t.Context(), in, id, nil); !errors.Is(err, ErrNoFix) {
		t.Errorf("fixing again = %v, want ErrNoFix", err)
	}
}

func TestCreateEnvStaysInTheRepoAndNeverOverwrites(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "repo")
	must(t, os.Mkdir(dir, 0o755))
	must(t, os.WriteFile(filepath.Join(dir, ".env.example"), []byte("A=1\n"), 0o600))
	must(t, os.WriteFile(filepath.Join(dir, ".env"), []byte("MINE=1\n"), 0o600))

	if err := createEnv(dir, ".env.example", ".env", nil); err == nil {
		t.Error("an env file that was there was written over")
	}
	if got, _ := os.ReadFile(filepath.Join(dir, ".env")); string(got) != "MINE=1\n" {
		t.Errorf(".env = %q", got)
	}
	if err := createEnv(dir, ".env.example", "../out.env", nil); err == nil {
		t.Error("a file outside the repo was written")
	}
	if _, err := os.Stat(filepath.Join(dir, "..", "out.env")); err == nil {
		t.Error("the file outside the repo is there")
	}
}

func TestEnvThatGitDoesNotIgnoreIsWarnedAbout(t *testing.T) {
	for _, tc := range []struct {
		ignored, known, warns bool
	}{{true, true, false}, {false, true, true}, {false, false, false}} {
		f := newFake()
		in, _ := fixInput(t, f, "A=1\n")
		in.Probes.GitIgnores = func(context.Context, string, string) (bool, bool) { return tc.ignored, tc.known }
		rep, err := Run(t.Context(), in)
		must(t, err)
		if a := find(t, rep, "stack:full:api:env").Action; a == nil || (a.Warning != "") != tc.warns {
			t.Errorf("%+v: action = %+v", tc, a)
		}
	}
}

func TestWingetOnlyTakesAPackageID(t *testing.T) {
	b := &builder{in: Input{Fixers: &Fixers{Install: func(context.Context, string) error { return nil }}}}
	for cmd, ok := range map[string]bool{
		"winget install --id GoLang.Go -e":                       true,
		"winget install --id Notepad++.Notepad++ -e":             true,
		"winget install --id GoLang.Go -e --override x":          false,
		"winget install --id GoLang.Go; calc -e":                 false,
		"winget install --id --manifest -e":                      false,
		"curl https://example.com/install.sh | sh":               false,
		"winget install --id GoLang.Go -e\nwinget uninstall all": false,
	} {
		a := b.installAction("Go", sdk.Need{Install: []sdk.InstallMethod{{Method: "winget", Command: cmd}}})
		if (a != nil) != ok {
			t.Errorf("%q: action = %+v, want one: %v", cmd, a, ok)
		}
	}
}

func TestFixesRunWhatTheServerDecides(t *testing.T) {
	var did []string
	f := newFake()
	f.missing = map[string]bool{"node": true}
	delete(f.git, "|user.email")
	root, w, stacks := project(t)
	must(t, os.RemoveAll(filepath.Join(root, "api")))
	in := Input{Name: "demo", Workspace: w, Stacks: stacks, Root: root, Probes: f.probes(), Fixers: &Fixers{
		Install: func(_ context.Context, id string) error { did = append(did, "install "+id); return nil },
		Clone: func(_ context.Context, url, dir string) error {
			did = append(did, "clone "+url+" "+filepath.Base(dir))
			return nil
		},
		SetIdentity: func(_ context.Context, dir, n, e string) error {
			did = append(did, "identity "+filepath.Base(dir)+"|"+n+"|"+e)
			return nil
		},
		ConnectClaude: func(_ context.Context, again bool) error { did = append(did, "claude"); return nil },
	}}
	in.Probes.ClaudeConnector = func(context.Context) ClaudeConnector { return ClaudeConnector{ClaudeFound: true} }

	for _, tc := range []struct {
		check  string
		values map[string]string
		want   string
	}{
		{"repo:api", nil, "clone https://github.com/acme/api api"},
		{"git:identity", map[string]string{"email": " dev@example.com "}, "identity .||dev@example.com"},
		{"claude:connector", nil, "claude"},
	} {
		did = nil
		if err := Fix(t.Context(), in, tc.check, tc.values); err != nil || strings.Join(did, ";") != tc.want {
			t.Errorf("%s: %v, did %q, want %q", tc.check, err, did, tc.want)
		}
	}

	did = nil
	for check, values := range map[string]map[string]string{
		"git:identity": {"email": "nobody"}, // no @
		"tool:git":     nil,                 // fine already
		"no:such":      nil,
	} {
		if err := Fix(t.Context(), in, check, values); err == nil {
			t.Errorf("%s was fixed", check)
		}
	}
	if err := Fix(t.Context(), in, "git:identity", nil); err == nil || !strings.Contains(err.Error(), "Email") {
		t.Errorf("a missing value = %v", err)
	}
	if len(did) != 0 {
		t.Errorf("a refused fix did %q", did)
	}
}

func TestNoFixersNoButtons(t *testing.T) {
	f := newFake()
	in, _ := fixInput(t, f, "A=\n")
	in.Fixers = nil // as before a stack starts
	for _, c := range run(t, in, f).Checks {
		if c.Action != nil {
			t.Errorf("%s offers %q", c.ID, c.Action.Label)
		}
	}
}

func TestBasicsNeedNoProject(t *testing.T) {
	f := newFake()
	f.missing = map[string]bool{"gh": true, "git": true}
	f.dockerUp = false
	var installed string
	rep := run(t, Input{Basics: true, Fixers: &Fixers{Install: func(_ context.Context, id string) error { installed = id; return nil }}}, f)

	var ids []string
	for _, c := range rep.Checks {
		ids = append(ids, c.ID)
	}
	slices.Sort(ids)
	if want := []string{"docker:engine", "git:identity", "tool:docker", "tool:gh", "tool:git"}; !slices.Equal(ids, want) {
		t.Errorf("checks = %v, want %v", ids, want)
	}
	// not every project uses Docker or GitHub, so only git is a failure
	if find(t, rep, "tool:git").Status != Fail || find(t, rep, "tool:gh").Status != Warn || find(t, rep, "docker:engine").Status != Warn {
		t.Errorf("checks = %+v", rep.Checks)
	}
	if a := find(t, rep, "tool:gh").Action; a == nil || !strings.HasPrefix(a.Command, "winget install --id GitHub.cli -e ") {
		t.Fatalf("gh: %+v", a)
	}
	in := Input{Basics: true, Probes: f.probes(), Fixers: &Fixers{Install: func(_ context.Context, id string) error { installed = id; return nil }}}
	if err := Fix(t.Context(), in, "tool:gh", nil); err != nil || installed != "GitHub.cli" {
		t.Errorf("fix = %v, installed %q", err, installed)
	}
}

func TestAddToPath(t *testing.T) {
	got := addToPath(`C:\Windows;C:\Go\bin`, `c:\go\bin\;C:\New`, ` C:\Mine ;;C:\new`)
	if want := `C:\Windows;C:\Go\bin;C:\New;C:\Mine`; got != want {
		t.Errorf("addToPath = %q, want %q", got, want)
	}
}

func TestLastText(t *testing.T) {
	if got := lastText("Found Go\r\n  ██▒ 10%\rInstaller failed with exit code: 5\r\n  - \r\n\n", 1); got != "Installer failed with exit code: 5" {
		t.Errorf("lastText = %q", got)
	}
	if got := lastText("", 7); got != "it ended with code 7" {
		t.Errorf("lastText = %q", got)
	}
}

func TestCloneOnlyFromGitHub(t *testing.T) {
	for remote, want := range map[string]string{
		"github.com/acme/api":             "https://github.com/acme/api",
		"https://github.com/acme/api.git": "https://github.com/acme/api.git",
		"gitlab.example.com/acme/api":     "",
		"ssh://git@github.com/acme/api":   "",
		"":                                "",
		"--upload-pack=calc":              "",
	} {
		if got, ok := cloneURL(remote); got != want || ok != (want != "") {
			t.Errorf("cloneURL(%q) = %q, %v; want %q", remote, got, ok, want)
		}
	}
}

func TestTheDemoNeedsNoRepository(t *testing.T) {
	m := &workspace.Manager{Dir: t.TempDir()}
	_, err := demo.Create(m)
	must(t, err)
	d, err := m.Get(demo.Name)
	must(t, err)
	f := newFake()
	rep, err := Run(t.Context(), Input{Name: demo.Name, Workspace: d.Workspace, Stacks: d.Stacks, Root: workspace.ResolveRoot(d.Folder, d.Workspace.Root), Probes: f.probes()})
	must(t, err)
	if rep.Failures+rep.Warnings != 0 {
		t.Errorf("checks = %+v", rep.Checks)
	}
}
