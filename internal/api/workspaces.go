package api

import (
	"errors"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/labstack/echo/v4"

	"github.com/shadovxw/devdeck/internal/demo"
	"github.com/shadovxw/devdeck/internal/detect"
	"github.com/shadovxw/devdeck/internal/supervisor"
	"github.com/shadovxw/devdeck/internal/workspace"
)

// maxBody keeps a stray upload from filling memory; real workspace files are tiny.
const maxBody = 512 << 10

// limitBody rejects request bodies over maxBody. Echo's own middleware package
// would add a dependency for what is a few lines.
func limitBody(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		if c.Request().ContentLength > maxBody {
			return echo.NewHTTPError(http.StatusRequestEntityTooLarge, "that is too large")
		}
		c.Request().Body = http.MaxBytesReader(c.Response(), c.Request().Body, maxBody)
		return next(c)
	}
}

type validateRequest struct {
	Kind        workspace.Kind `json:"kind"`
	YAML        string         `json:"yaml"`
	WorkspaceID string         `json:"workspace_id"`
}

type validateResponse struct {
	Valid  bool              `json:"valid"`
	Issues []workspace.Issue `json:"issues"`
}

type scanRequest struct {
	Root string `json:"root"`
}

// scanResponse is the draft workspace, with how each repo in it could run.
type scanResponse struct {
	*workspace.ScanResult
	Found []foundRepo `json:"found"`
}

type foundRepo struct {
	Repo string `json:"repo"`
	detect.Result
}

// foundIn looks at how each repo under root could run. It only reads (package detect).
func foundIn(root string, repos []workspace.Repo) []foundRepo {
	out := []foundRepo{}
	for _, r := range repos {
		var found detect.Result
		dir, ok := workspace.JoinInside(root, r.Path)
		err := errors.New("outside the project")
		if ok {
			found, err = detect.Repo(r.ID, dir)
		}
		if err != nil { // such as a repo that isn't cloned yet
			found = detect.Result{Services: []detect.Service{}, Compose: []detect.Compose{}, Setup: []detect.Setup{}, Notes: []string{"Its folder can't be read on this computer."}}
		}
		out = append(out, foundRepo{Repo: r.ID, Result: found})
	}
	return out
}

type createRequest struct {
	YAML string `json:"yaml"`
	// Stack is the new project's first run mode, as a stack file ("" for none). Only for creating.
	Stack string `json:"stack,omitempty"`
	// BaseHash is the hash of the file the editor started from (from GET .../file). When it is set and the
	// file has changed since, an update is refused with a 409 and the file as it is now.
	BaseHash string `json:"base_hash,omitempty"`
}

// savedResponse is a workspace after an update, with the hash of the file as it was written.
type savedResponse struct {
	workspace.Summary
	Hash string `json:"hash"`
}

// conflictResponse is the answer to an update over a file that changed: the file as it is now.
type conflictResponse struct {
	Message string `json:"message"`
	YAML    string `json:"yaml"`
	Hash    string `json:"hash"`
}

// schemaKinds are the files that have a JSON Schema to serve (the editor's suggestions and checks).
var schemaKinds = map[string]bool{"workspace": true, "project": true, "stack": true, "flow": true, "feature": true, "log-filters": true}

type invalidResponse struct {
	Message string            `json:"message"`
	Issues  []workspace.Issue `json:"issues"`
}

func registerWorkspaces(g *echo.Group, m *workspace.Manager, sup *supervisor.Supervisor) {
	ws := g.Group("/workspaces", limitBody)

	ws.GET("", func(c echo.Context) error {
		return c.JSON(http.StatusOK, m.List())
	})

	// The fixed paths below are registered before /:id; Echo prefers them anyway.
	ws.POST("/validate", func(c echo.Context) error {
		var req validateRequest
		if err := c.Bind(&req); err != nil {
			return bindError(err)
		}
		switch req.Kind {
		case workspace.KindWorkspace, workspace.KindStack, workspace.KindFlow:
		default:
			return echo.NewHTTPError(http.StatusBadRequest, "kind must be workspace, stack or flow")
		}
		issues := m.Validate(req.Kind, req.YAML, req.WorkspaceID)
		if issues == nil {
			issues = []workspace.Issue{}
		}
		return c.JSON(http.StatusOK, validateResponse{Valid: !workspace.HasErrors(issues), Issues: issues})
	})

	ws.POST("/scan", func(c echo.Context) error {
		var req scanRequest
		if err := c.Bind(&req); err != nil {
			return bindError(err)
		}
		root := strings.TrimSpace(req.Root)
		if root == "" {
			return echo.NewHTTPError(http.StatusBadRequest, "choose a folder to scan")
		}
		abs := workspace.ResolveRoot("", root)
		if !filepath.IsAbs(abs) {
			return echo.NewHTTPError(http.StatusBadRequest, "write the full path of the folder, for example ~/code")
		}
		res, err := m.Scan(abs)
		if err != nil {
			return echo.NewHTTPError(http.StatusUnprocessableEntity, err.Error())
		}
		return c.JSON(http.StatusOK, scanResponse{ScanResult: res, Found: foundIn(filepath.FromSlash(res.Root), res.Repos)})
	})

	// POST /demo makes devdeck's own sample project, or answers with the one that is there. It doesn't start it.
	ws.POST("/demo", func(c echo.Context) error {
		sum, err := demo.Create(m)
		if errors.Is(err, workspace.ErrNoDir) {
			return echo.NewHTTPError(http.StatusServiceUnavailable, err.Error())
		}
		if err != nil {
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the demo couldn't be created")
		}
		return c.JSON(http.StatusOK, sum)
	})

	// GET /:id/found is how the repos of a saved project could run, for the Add stack form.
	ws.GET("/:id/found", func(c echo.Context) error {
		d, err := m.Get(c.Param("id"))
		switch {
		case errors.Is(err, workspace.ErrNotFound):
			return echo.NewHTTPError(http.StatusNotFound, "no such project")
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the project couldn't be read")
		}
		// An example's folders are only illustrations, and a file with errors has no repos to look at.
		if d.Workspace == nil || d.Source == workspace.SourceExample {
			return c.JSON(http.StatusOK, []foundRepo{})
		}
		return c.JSON(http.StatusOK, foundIn(workspace.ResolveRoot(d.Folder, d.Workspace.Root), d.Workspace.Repos))
	})

	ws.POST("", func(c echo.Context) error {
		var req createRequest
		if err := c.Bind(&req); err != nil {
			return bindError(err)
		}
		sum, issues, err := m.CreateWithStack(req.YAML, req.Stack)
		switch {
		case errors.Is(err, workspace.ErrInvalid):
			return c.JSON(http.StatusUnprocessableEntity, invalidResponse{Message: err.Error(), Issues: issues})
		case errors.Is(err, workspace.ErrExists):
			return echo.NewHTTPError(http.StatusConflict, err.Error())
		case errors.Is(err, workspace.ErrNoDir):
			return echo.NewHTTPError(http.StatusServiceUnavailable, err.Error())
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the project couldn't be saved")
		}
		return c.JSON(http.StatusCreated, sum)
	})

	// GET /:id/poster is the picture the project file names. The request names a project, never a file.
	ws.GET("/:id/poster", func(c echo.Context) error {
		data, kind, err := m.Poster(c.Param("id"))
		switch {
		case errors.Is(err, workspace.ErrNotFound):
			return echo.NewHTTPError(http.StatusNotFound, "no such project")
		case errors.Is(err, workspace.ErrNoPoster):
			return echo.NewHTTPError(http.StatusNotFound, "no poster")
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the poster couldn't be read")
		}
		h := c.Response().Header()
		// An SVG can hold script. It never runs in <img>, but opened at this address it would run as
		// devdeck's own origin, with the whole API. The sandbox stops that.
		h.Set("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		// The list's address carries the file's version, so that one can be kept.
		h.Set("Cache-Control", "no-cache")
		if c.QueryParam("v") != "" {
			h.Set("Cache-Control", "private, max-age=31536000, immutable")
		}
		return c.Blob(http.StatusOK, kind, data)
	})

	// GET /:id/file is workspace.yaml as text, for the editor.
	// GET /:id/file is workspace.yaml for the editor: the text, a hash that says which version it is, and its path.
	ws.GET("/:id/file", func(c echo.Context) error {
		file, err := m.File(c.Param("id"))
		switch {
		case errors.Is(err, workspace.ErrNotFound):
			return echo.NewHTTPError(http.StatusNotFound, "no such project")
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the project couldn't be read")
		}
		return c.JSON(http.StatusOK, file)
	})

	// GET /api/v1/schema/:kind is the JSON Schema of a kind of file, the same one the checks use. It is what
	// gives the editor its suggestions, and what VS Code reads from a "yaml-language-server" comment.
	g.GET("/schema/:kind", func(c echo.Context) error {
		kind := c.Param("kind")
		if !schemaKinds[kind] {
			return echo.NewHTTPError(http.StatusNotFound, "no such schema")
		}
		raw, err := workspace.SchemaJSON(workspace.Kind(kind))
		if err != nil {
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the schema couldn't be read")
		}
		return c.Blob(http.StatusOK, "application/schema+json", raw)
	})

	// POST /:id/repos/:repo/git-init runs git init in a repo's folder (the fix for "isn't a git repository").
	ws.POST("/:id/repos/:repo/git-init", func(c echo.Context) error {
		err := m.GitInit(c.Request().Context(), c.Param("id"), c.Param("repo"))
		switch {
		case errors.Is(err, workspace.ErrNotFound), errors.Is(err, workspace.ErrNoRepo):
			return echo.NewHTTPError(http.StatusNotFound, "no such project or repo")
		case errors.Is(err, workspace.ErrReadOnly):
			return echo.NewHTTPError(http.StatusForbidden, err.Error())
		case errors.Is(err, workspace.ErrNoFolder):
			return echo.NewHTTPError(http.StatusUnprocessableEntity, err.Error())
		case errors.Is(err, workspace.ErrHasGit):
			return echo.NewHTTPError(http.StatusConflict, err.Error())
		case err != nil:
			c.Logger().Error(oneLine(err))
			return echo.NewHTTPError(http.StatusInternalServerError, "git init didn't work")
		}
		return c.NoContent(http.StatusNoContent)
	})

	// PUT /:id replaces the workspace's workspace.yaml with new text. The text is checked first;
	// the name can't change; a sample can't be changed. The old file is kept as workspace.yaml.prev.
	// With a base_hash, a file that changed since is not overwritten: 409 with the file as it is now.
	ws.PUT("/:id", func(c echo.Context) error {
		var req createRequest
		if err := c.Bind(&req); err != nil {
			return bindError(err)
		}
		sum, hash, issues, err := m.UpdateIf(c.Param("id"), req.YAML, req.BaseHash)
		switch {
		case errors.Is(err, workspace.ErrConflict):
			now, ferr := m.File(c.Param("id"))
			if ferr != nil {
				return echo.NewHTTPError(http.StatusConflict, err.Error())
			}
			return c.JSON(http.StatusConflict, conflictResponse{Message: err.Error(), YAML: now.YAML, Hash: now.Hash})
		case errors.Is(err, workspace.ErrInvalid):
			return c.JSON(http.StatusUnprocessableEntity, invalidResponse{Message: err.Error(), Issues: issues})
		case errors.Is(err, workspace.ErrNotFound):
			return echo.NewHTTPError(http.StatusNotFound, "no such project")
		case errors.Is(err, workspace.ErrReadOnly):
			return echo.NewHTTPError(http.StatusForbidden, err.Error())
		case errors.Is(err, workspace.ErrRenameWorkspace):
			return echo.NewHTTPError(http.StatusConflict, err.Error())
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the project couldn't be saved")
		}
		return c.JSON(http.StatusOK, savedResponse{Summary: *sum, Hash: hash})
	})

	ws.GET("/:id", func(c echo.Context) error {
		d, err := m.Get(c.Param("id"))
		switch {
		case errors.Is(err, workspace.ErrNotFound):
			return echo.NewHTTPError(http.StatusNotFound, "no such project")
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the project couldn't be read")
		}
		return c.JSON(http.StatusOK, d)
	})

	// DELETE /:id removes one of the user's own workspaces from devdeck. Its folder
	// moves to .trash, so nothing is lost for good, and the repositories it describes
	// are not touched. A workspace with a running stack can't be deleted.
	ws.DELETE("/:id", func(c echo.Context) error {
		id := c.Param("id")
		if sup != nil {
			for _, r := range sup.List() {
				if r.Workspace == id {
					return echo.NewHTTPError(http.StatusConflict, "stop this project before deleting it")
				}
			}
		}
		err := m.Delete(id)
		switch {
		case errors.Is(err, workspace.ErrNotFound):
			return echo.NewHTTPError(http.StatusNotFound, "no such project")
		case errors.Is(err, workspace.ErrReadOnly):
			return echo.NewHTTPError(http.StatusForbidden, err.Error())
		case err != nil:
			c.Logger().Error(err)
			return echo.NewHTTPError(http.StatusInternalServerError, "the project couldn't be deleted")
		}
		return c.NoContent(http.StatusNoContent)
	})
}

func bindError(err error) error {
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		return echo.NewHTTPError(http.StatusRequestEntityTooLarge, "that is too large")
	}
	return echo.NewHTTPError(http.StatusBadRequest, "that request couldn't be read")
}
