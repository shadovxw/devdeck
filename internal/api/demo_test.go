package api

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"

	"github.com/shadovxw/devdeck/internal/demo"
	"github.com/shadovxw/devdeck/internal/supervisor"
	"github.com/shadovxw/devdeck/internal/workspace"
)

func TestDemoCanBeCreatedAndStarted(t *testing.T) {
	m := &workspace.Manager{Dir: filepath.Join(t.TempDir(), "workspaces")}
	e := serverWith(t, m)
	for range 2 { // the second time it is there already
		if rec := postJSON(e, http.MethodPost, "/api/v1/workspaces/demo", nil); rec.Code != http.StatusOK {
			t.Fatalf("demo = %d %s", rec.Code, rec.Body)
		}
	}
	d, err := m.Get(demo.Name)
	if err != nil {
		t.Fatal(err)
	}
	if rows := localRepos(m); len(rows) != 0 {
		t.Errorf("the demo's folder is listed as a repository: %+v", rows)
	}

	spec, err := supervisor.Plan(d.ID, workspace.ResolveRoot(d.Folder, d.Workspace.Root), d.Workspace, d.Stacks, demo.RunMode)
	if err != nil {
		t.Fatal(err)
	}
	exe, _ := os.Executable()
	for _, s := range spec.Services {
		// devdeck needn't be on the PATH: its services are this program
		if s.Argv[0] != exe || s.Argv[1] != demo.Arg {
			t.Errorf("%s runs %v", s.ID, s.Argv)
		}
	}
}
