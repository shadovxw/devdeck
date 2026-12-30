package api

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"

	"github.com/labstack/echo/v4"

	"github.com/shadovxw/devdeck/internal/flow"
	"github.com/shadovxw/devdeck/internal/workspace"
)

const (
	defaultFlowRuns = 50
	maxFlowRuns     = 200
)

// flowRow is a flow as the list shows it: its file, what to ask before it runs, and its last run.
type flowRow struct {
	workspace.FlowFile
	// Writes are the ids of the steps that may change something. With any, running it needs a yes.
	Writes []string `json:"writes"`
	// Revision changes when the flow does. A yes is for the revision that was shown.
	Revision string `json:"revision"`
	// Problem says why it can't run.
	Problem string    `json:"problem,omitempty"`
	Last    *flow.Run `json:"last,omitempty"`
}

func newFlowRow(d *workspace.Detail, f workspace.FlowFile) flowRow {
	raw, _ := json.Marshal(f) // plain data from a YAML file: it always marshals
	sum := sha256.Sum256(raw)
	row := flowRow{FlowFile: f, Writes: flow.Writes(f), Revision: hex.EncodeToString(sum[:8])}
	switch err := flow.Ready(f); {
	case d.Source != workspace.SourceLocal:
		row.Problem = "example projects don't run flows: add your own project"
	case d.Workspace == nil || d.Errors > 0:
		row.Problem = "this project has errors: fix them first"
	case err != nil:
		row.Problem = err.Error()
	}
	return row
}

type flowRunRequest struct {
	Confirm  bool   `json:"confirm"`
	Revision string `json:"revision"`
	// Repos limits a flow that runs in every repo to these. Empty means all.
	Repos []string `json:"repos"`
}

// registerFlows adds a project's flows (dev-plans/2026-12-30-next-level §4):
//
//	GET  /workspaces/:id/flows             every flow, with its last run
//	POST /workspaces/:id/flows/:flow/run   runs one; {"confirm": true, "revision": ...} when a step may change something
//	GET  /flow-runs?workspace=&flow=&limit= the newest runs
//	GET  /flow-runs/:run                   one run, step by step
//	GET  /flow-runs/:run/steps/:seq/output what a step printed, while it runs too
//	POST /flow-runs/:run/cancel            stops a run
//
// Flows run on this computer only, and their commands without a shell.
func registerFlows(g *echo.Group, m *workspace.Manager, runner *flow.Runner) {
	g.GET("/workspaces/:id/flows", func(c echo.Context) error {
		d, err := m.Get(c.Param("id"))
		if err != nil {
			return workspaceError(err)
		}
		last, err := runner.Latest(c.Request().Context(), d.ID)
		if err != nil {
			return flowError(c, err)
		}
		rows := make([]flowRow, 0, len(d.Flows))
		for _, f := range d.Flows {
			row := newFlowRow(d, f)
			if r, ok := last[f.Name]; ok {
				row.Last = &r
			}
			rows = append(rows, row)
		}
		return c.JSON(http.StatusOK, rows)
	})

	g.POST("/workspaces/:id/flows/:flow/run", func(c echo.Context) error {
		var req flowRunRequest
		if err := c.Bind(&req); err != nil {
			return bindError(err)
		}
		d, err := m.Get(c.Param("id"))
		if err != nil {
			return workspaceError(err)
		}
		i := slices.IndexFunc(d.Flows, func(f workspace.FlowFile) bool { return f.Name == c.Param("flow") })
		if i < 0 {
			return echo.NewHTTPError(http.StatusNotFound, "this project has no such flow")
		}
		row := newFlowRow(d, d.Flows[i])
		if row.Problem != "" {
			return echo.NewHTTPError(http.StatusUnprocessableEntity, row.Problem)
		}
		if len(row.Writes) > 0 && (!req.Confirm || req.Revision == "") {
			return echo.NewHTTPError(http.StatusBadRequest, "this flow can change something: send confirm and the revision you looked at to go ahead")
		}
		if req.Revision != "" && req.Revision != row.Revision {
			return echo.NewHTTPError(http.StatusConflict, "this flow changed since you looked at it: look again before you run it")
		}
		repos, err := flowRepos(d, row.FlowFile, req.Repos)
		if err != nil {
			return echo.NewHTTPError(http.StatusUnprocessableEntity, err.Error())
		}
		run, err := runner.Start(d.ID, row.FlowFile, repos)
		if err != nil {
			return flowError(c, err)
		}
		return c.JSON(http.StatusAccepted, run)
	})

	g.GET("/flow-runs", func(c echo.Context) error {
		limit := defaultFlowRuns
		if n, err := strconv.Atoi(c.QueryParam("limit")); err == nil && n > 0 {
			limit = min(n, maxFlowRuns)
		}
		runs, err := runner.List(c.Request().Context(), c.QueryParam("workspace"), c.QueryParam("flow"), limit)
		if err != nil {
			return flowError(c, err)
		}
		return c.JSON(http.StatusOK, runs)
	})

	g.GET("/flow-runs/:run", func(c echo.Context) error {
		run, err := runner.Get(c.Request().Context(), c.Param("run"))
		if err != nil {
			return flowError(c, err)
		}
		return c.JSON(http.StatusOK, run)
	})

	g.GET("/flow-runs/:run/steps/:seq/output", func(c echo.Context) error {
		seq, err := strconv.Atoi(c.Param("seq"))
		if err != nil {
			return flowError(c, flow.ErrNotFound)
		}
		out, err := runner.Output(c.Request().Context(), c.Param("run"), seq)
		if err != nil {
			return flowError(c, err)
		}
		return c.JSON(http.StatusOK, map[string]string{"output": out})
	})

	g.POST("/flow-runs/:run/cancel", func(c echo.Context) error {
		if runner.Cancel(c.Param("run")) {
			return c.NoContent(http.StatusNoContent)
		}
		if _, err := runner.Get(c.Request().Context(), c.Param("run")); err != nil {
			return flowError(c, err)
		}
		return echo.NewHTTPError(http.StatusConflict, "this run has already ended")
	})
}

// flowRepos are the project's repos a flow may run in, or only those asked for.
func flowRepos(d *workspace.Detail, f workspace.FlowFile, only []string) ([]flow.Repo, error) {
	if len(only) > 0 && f.ForEach != "repo" {
		return nil, errors.New("this flow's steps name their own repos, so repos can't be chosen")
	}
	root := workspace.ResolveRoot(d.Folder, d.Workspace.Root)
	var repos []flow.Repo
	for _, r := range d.Workspace.Repos {
		dir, ok := workspace.JoinInside(root, r.Path)
		if ok && (len(only) == 0 || slices.Contains(only, r.ID)) {
			repos = append(repos, flow.Repo{ID: r.ID, Dir: dir})
		}
	}
	for _, id := range only {
		if !slices.ContainsFunc(repos, func(r flow.Repo) bool { return r.ID == id }) {
			return nil, fmt.Errorf("this project has no repo %q", id)
		}
	}
	return repos, nil
}

func flowError(c echo.Context, err error) error {
	switch {
	case errors.Is(err, flow.ErrNotFound):
		return echo.NewHTTPError(http.StatusNotFound, err.Error())
	case errors.Is(err, flow.ErrRunning):
		return echo.NewHTTPError(http.StatusConflict, err.Error())
	case errors.Is(err, flow.ErrRefused):
		return echo.NewHTTPError(http.StatusUnprocessableEntity, err.Error())
	}
	c.Logger().Error(err)
	return echo.NewHTTPError(http.StatusInternalServerError, "devdeck's record of flow runs couldn't be used")
}
