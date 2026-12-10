// Package tracker is devdeck's personal tracker: boards, cards and views,
// ported from Focalboard's server (see third_party/focalboard). This file
// replaces Focalboard's own server package: it assembles the store, app, API
// and WebSocket in single-user mode and mounts them on devdeck's HTTP server.
package tracker

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"

	"github.com/gorilla/mux"
	"github.com/labstack/echo/v4"
	"github.com/mattermost/mattermost/server/public/shared/mlog"
	"github.com/rs/zerolog"

	"github.com/shadovxw/devdeck/internal/tracker/api"
	"github.com/shadovxw/devdeck/internal/tracker/app"
	"github.com/shadovxw/devdeck/internal/tracker/auth"
	"github.com/shadovxw/devdeck/internal/tracker/model"
	"github.com/shadovxw/devdeck/internal/tracker/services/audit"
	"github.com/shadovxw/devdeck/internal/tracker/services/config"
	"github.com/shadovxw/devdeck/internal/tracker/services/metrics"
	"github.com/shadovxw/devdeck/internal/tracker/services/notify"
	"github.com/shadovxw/devdeck/internal/tracker/services/notify/notifylogger"
	"github.com/shadovxw/devdeck/internal/tracker/services/permissions/localpermissions"
	"github.com/shadovxw/devdeck/internal/tracker/services/store"
	"github.com/shadovxw/devdeck/internal/tracker/services/store/sqlstore"
	"github.com/shadovxw/devdeck/internal/tracker/services/webhook"
	"github.com/shadovxw/devdeck/internal/tracker/ws"
)

// Prefix is where the tracker's API and WebSocket are served:
// REST under Prefix+"/api/v2/...", the WebSocket at Prefix+"/ws".
const Prefix = "/api/tracker"

// maxFileSize caps an attachment upload.
const maxFileSize = 50 << 20

// Tracker is a running tracker.
type Tracker struct {
	token    string
	logger   *mlog.Logger
	store    store.Store
	app      *app.App
	notifier *notify.Service
	audit    *audit.Audit
	handler  http.Handler
}

// Options says where the tracker keeps its data.
type Options struct {
	// DataDir is devdeck's data folder. The tracker uses tracker.db and tracker/files inside it.
	DataDir string
	// Log receives the tracker's log records.
	Log zerolog.Logger
}

// New opens tracker.db (applying its migrations), and builds the app and its routes.
func New(o Options) (_ *Tracker, err error) {
	t := &Tracker{}
	defer func() {
		if err != nil {
			t.Close()
		}
	}()

	if t.logger, err = newLogger(o.Log); err != nil {
		return nil, fmt.Errorf("tracker logger: %w", err)
	}
	if t.token, err = randomToken(); err != nil {
		return nil, err
	}

	filesDir := filepath.Join(o.DataDir, "tracker", "files")
	if err = os.MkdirAll(filesDir, 0o700); err != nil {
		return nil, fmt.Errorf("tracker files folder: %w", err)
	}
	dbPath := filepath.Join(o.DataDir, "tracker.db")
	dsn := "file:" + filepath.ToSlash(dbPath) +
		"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)"

	cfg := &config.Configuration{
		ServerRoot:     "http://localhost",
		DBType:         model.SqliteDBType,
		DBConfigString: dsn,
		DBPingAttempts: 1,
		FilesDriver:    "local",
		FilesPath:      filesDir,
		MaxFileSize:    maxFileSize,
		AuthMode:       "native",
		LocalOnly:      true,
		FeatureFlags:   map[string]string{},
		// Session and notification settings keep Focalboard's defaults.
		SessionExpireTime:      60 * 60 * 24 * 30,
		SessionRefreshTime:     60 * 60 * 5,
		NotifyFreqCardSeconds:  120,
		NotifyFreqBoardSeconds: 86400,
	}

	db, err := sql.Open(cfg.DBType, cfg.DBConfigString)
	if err != nil {
		return nil, fmt.Errorf("open tracker.db: %w", err)
	}
	if err = db.Ping(); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("open tracker.db: %w", err)
	}
	t.store, err = sqlstore.New(sqlstore.Params{
		DBType:           cfg.DBType,
		ConnectionString: cfg.DBConfigString,
		DBPingAttempts:   cfg.DBPingAttempts,
		Logger:           t.logger,
		DB:               db,
		IsSingleUser:     true,
	})
	if err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("tracker store: %w", err)
	}

	perms := localpermissions.New(t.store, t.logger)
	authenticator := auth.New(cfg, t.store, perms)
	wsServer := ws.NewServer(authenticator, t.token, false, t.logger, t.store)

	if t.audit, err = audit.NewAudit(); err != nil {
		return nil, fmt.Errorf("tracker audit: %w", err)
	}
	if t.notifier, err = notify.New(t.logger, notifylogger.New(t.logger, mlog.LvlDebug)); err != nil {
		return nil, fmt.Errorf("tracker notifications: %w", err)
	}

	t.app = app.New(cfg, wsServer, app.Services{
		Auth:          authenticator,
		Store:         t.store,
		FilesBackend:  localFiles{dir: filesDir},
		Webhook:       webhook.NewClient(cfg, t.logger),
		Metrics:       metrics.NewMetrics(metrics.InstanceInfo{Version: model.CurrentVersion}),
		Notifications: t.notifier,
		Logger:        t.logger,
		Permissions:   perms,
	})
	if _, err = t.app.GetRootTeam(); err != nil {
		return nil, fmt.Errorf("tracker root team: %w", err)
	}

	router := mux.NewRouter()
	api.NewAPI(t.app, t.token, cfg.AuthMode, perms, t.logger, t.audit).RegisterRoutes(router)
	wsServer.RegisterRoutes(router)
	t.handler = http.StripPrefix(Prefix, t.withToken(router))
	return t, nil
}

// Register mounts the tracker on e. devdeck's Host/Origin guard, added with e.Use,
// covers these routes as it does the rest of the API.
func (t *Tracker) Register(e *echo.Echo) {
	h := echo.WrapHandler(t.handler)
	e.Any(Prefix+"/*", h)
	// The web app reads the single-user token here and keeps it as its session
	// token, which its WebSocket needs. Same origin only, like every devdeck route.
	e.GET(Prefix+"/token", func(c echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{"token": t.token})
	})
}

// Token is the single-user token. HTTP requests through devdeck get it added; the
// web app needs it to authenticate its WebSocket.
func (t *Tracker) Token() string { return t.token }

// withToken adds the single-user token to requests that have none. devdeck has no
// login and listens on 127.0.0.1 only, so every allowed request is the local user.
func (t *Tracker) withToken(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") == "" {
			r.Header.Set("Authorization", "Bearer "+t.token)
		}
		next.ServeHTTP(w, r)
	})
}

// Close stops the app and closes tracker.db. It is safe on a partly built Tracker.
func (t *Tracker) Close() {
	if t.app != nil {
		t.app.Shutdown()
	}
	if t.notifier != nil {
		_ = t.notifier.Shutdown()
	}
	if t.audit != nil {
		_ = t.audit.Shutdown()
	}
	if t.store != nil {
		_ = t.store.Shutdown()
	}
	if t.logger != nil {
		_ = t.logger.Shutdown()
	}
}

func randomToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("tracker token: %w", err)
	}
	return hex.EncodeToString(b), nil
}
