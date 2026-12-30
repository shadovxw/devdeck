package api

import (
	"context"
	"errors"
	"net/http"
	"sync"

	"github.com/labstack/echo/v4"

	"github.com/shadovxw/devdeck/internal/doctor"
	"github.com/shadovxw/devdeck/internal/gitx"
	"github.com/shadovxw/devdeck/internal/remote"
	"github.com/shadovxw/devdeck/internal/workspace"
)

// claudeProbe looks for devdeck's connector in Claude Code's settings. Tests replace it so a
// run doesn't depend on whose machine it is.
var claudeProbe = doctor.DetectClaudeConnector

// registerDoctor adds the Health page's routes: the check, and the fixes some checks offer.
func registerDoctor(g *echo.Group, d Deps) {
	// GET /doctor?workspace=<id>[&stack=<name>] checks the machine for a workspace, or for one stack
	// of it. Without a workspace it checks what every project needs: git, Docker and gh. It only reads.
	g.GET("/doctor", func(c echo.Context) error {
		in, err := d.doctorInput(c, c.QueryParam("workspace"), c.QueryParam("stack"))
		if err != nil {
			return err
		}
		rep, err := doctor.Run(c.Request().Context(), in)
		switch {
		case errors.Is(err, doctor.ErrNoSuchStack):
			return echo.NewHTTPError(http.StatusNotFound, err.Error())
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the check couldn't be run")
		}
		return c.JSON(http.StatusOK, rep)
	})

	// POST /doctor/fix makes the fix one check offers. It takes the check's id and the values the fix
	// asked for, never a command: internal/doctor decides what runs. Values may be secrets, so they
	// are neither logged nor sent back. 204 when done; the page then checks again.
	var running sync.Map
	g.POST("/doctor/fix", func(c echo.Context) error {
		var body struct {
			Workspace string            `json:"workspace"`
			Stack     string            `json:"stack"`
			Check     string            `json:"check"`
			Values    map[string]string `json:"values"`
			Confirm   bool              `json:"confirm"`
		}
		if err := c.Bind(&body); err != nil {
			return bindError(err)
		}
		if body.Check == "" {
			return echo.NewHTTPError(http.StatusBadRequest, "say which check to fix")
		}
		if !body.Confirm {
			return echo.NewHTTPError(http.StatusBadRequest, "this changes your computer: send {\"confirm\": true} to go ahead")
		}
		in, err := d.doctorInput(c, body.Workspace, body.Stack)
		if err != nil {
			return err
		}
		if _, busy := running.LoadOrStore(body.Check, struct{}{}); busy {
			return echo.NewHTTPError(http.StatusConflict, "this fix is already running")
		}
		defer running.Delete(body.Check)

		// An install or a clone goes on when the page is closed: half of one is worse than none.
		err = doctor.Fix(context.WithoutCancel(c.Request().Context()), in, body.Check, body.Values)
		switch {
		case errors.Is(err, doctor.ErrNoSuchStack):
			return echo.NewHTTPError(http.StatusNotFound, err.Error())
		case errors.Is(err, doctor.ErrNoFix), errors.Is(err, remote.ErrSigningIn):
			return echo.NewHTTPError(http.StatusConflict, err.Error())
		case err != nil:
			return echo.NewHTTPError(http.StatusUnprocessableEntity, err.Error())
		}
		return c.NoContent(http.StatusNoContent)
	}, limitBody)
}

// doctorInput is what to check for a workspace, or for a computer with none yet (id "").
func (d Deps) doctorInput(c echo.Context, id, stack string) (doctor.Input, error) {
	if id == "" {
		return doctor.Input{Basics: true, Plugins: d.Plugins, Fixers: d.fixers("", false)}, nil
	}
	w, err := d.Workspaces.Get(id)
	if errors.Is(err, workspace.ErrNotFound) {
		return doctor.Input{}, echo.NewHTTPError(http.StatusNotFound, "no such workspace")
	}
	if err != nil {
		c.Logger().Error(err)
		return doctor.Input{}, echo.NewHTTPError(http.StatusInternalServerError, "the workspace couldn't be read")
	}
	if w.Workspace == nil {
		return doctor.Input{}, echo.NewHTTPError(http.StatusUnprocessableEntity, "this workspace has errors: fix them first, then check the machine")
	}
	in := doctor.Input{
		Name:      id,
		Workspace: w.Workspace,
		Stacks:    w.Stacks,
		Stack:     stack,
		Root:      workspace.ResolveRoot(w.Folder, w.Workspace.Root),
		Plugins:   d.Plugins,
		Probes:    doctor.Probes{ClaudeConnector: claudeProbe},
		Fixers:    d.fixers(id, w.Source == workspace.SourceLocal),
	}
	if d.Supervisor != nil {
		// the ports held by stacks devdeck is running, so they aren't called taken
		in.OwnPorts = d.Supervisor.OwnPorts(id, stack)
	}
	return in, nil
}

// fixers are the changes the Health page may make. own is false for a sample workspace, whose repos
// and hosts are made up: nothing is cloned or signed in to for one.
func (d Deps) fixers(ws string, own bool) *doctor.Fixers {
	f := &doctor.Fixers{Install: d.InstallTool, ConnectClaude: d.ConnectClaude}
	if d.GitX != nil {
		f.SetIdentity = func(ctx context.Context, dir, name, email string) error {
			if dir == "" {
				return d.GitX.Git.SetIdentity(ctx, name, email)
			}
			defer lockRepo(dir)()
			return d.GitX.Git.ApplyIdentity(ctx, dir, gitx.Connection{Name: name, Email: email})
		}
	}
	if d.GitX != nil && own {
		f.Clone = func(ctx context.Context, address, dir string) error {
			cfg, err := d.GitX.Store.Load()
			if err != nil {
				return errors.New("the git accounts couldn't be read")
			}
			defer lockRepo(dir)()
			_, err = cloneRepo(ctx, d.GitX, cfg, address, dir)
			return err
		}
	}
	if d.Hosts != nil && own {
		f.SignInAWS = func(ctx context.Context, host string) error { return d.Hosts.SignIn(ctx, ws, host) }
	}
	return f
}
