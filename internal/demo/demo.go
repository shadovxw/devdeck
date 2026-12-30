// Package demo is devdeck's own sample project: a small shop with a web page, an API and a worker. Its
// services are part of this program, so it runs without Docker, an account or any other tool.
package demo

import (
	"embed"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/shadovxw/devdeck/internal/workspace"
)

const (
	// Name is the project's name and id.
	Name = "devdeck-demo"
	// RunMode is the one that starts all three services.
	RunMode = "dev"
	// Arg is the program's argument that runs one of the services: `devdeck demo-service web`.
	Arg = "demo-service"

	readme = "README.md"
)

//go:embed files
var files embed.FS

func text(name string) string {
	b, err := files.ReadFile("files/" + name)
	if err != nil {
		panic(err) // it is built in, so this can't happen in a program that passed its tests
	}
	return string(b)
}

// Create saves the demo as one of the user's own projects, so it can be run, changed and deleted like any
// other. One that is already there is kept as it is. Its folders are inside the project's own.
func Create(m *workspace.Manager) (*workspace.Summary, error) {
	sum, _, err := m.CreateWithStack(text("workspace.yaml"), text("dev.yaml"))
	if err != nil && !errors.Is(err, workspace.ErrExists) {
		return nil, err
	}
	d, gerr := m.Get(Name)
	if gerr != nil {
		return nil, gerr
	}
	if sum == nil {
		return &d.Summary, nil
	}
	for _, r := range d.Workspace.Repos {
		if err := os.MkdirAll(filepath.Join(d.Folder, r.Path), 0o755); err != nil {
			return nil, fmt.Errorf("make the demo's folders: %w", errors.Join(err, m.Delete(Name)))
		}
	}
	if err := os.WriteFile(filepath.Join(d.Folder, readme), []byte(text(readme)), 0o644); err != nil {
		return nil, fmt.Errorf("write the demo's readme: %w", errors.Join(err, m.Delete(Name)))
	}
	return sum, nil
}
