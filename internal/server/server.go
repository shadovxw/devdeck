// Package server builds and runs the devdeck server: the store, the event bus, the
// logs, the supervisor, the remote tunnels and the HTTP API (with the web app when the
// build has it). `devdeck serve` and the desktop app both run one of these.
package server

import (
	"context"
	"errors"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/rs/zerolog"
	"github.com/rs/zerolog/log"

	"github.com/shadovxw/devdeck/internal/api"
	"github.com/shadovxw/devdeck/internal/config"
	"github.com/shadovxw/devdeck/internal/dialog"
	"github.com/shadovxw/devdeck/internal/dockerx"
	"github.com/shadovxw/devdeck/internal/doctor"
	"github.com/shadovxw/devdeck/internal/events"
	"github.com/shadovxw/devdeck/internal/flow"
	"github.com/shadovxw/devdeck/internal/gitx"
	"github.com/shadovxw/devdeck/internal/logs"
	"github.com/shadovxw/devdeck/internal/mcp"
	"github.com/shadovxw/devdeck/internal/remote"
	"github.com/shadovxw/devdeck/internal/secrets"
	"github.com/shadovxw/devdeck/internal/store"
	"github.com/shadovxw/devdeck/internal/supervisor"
	"github.com/shadovxw/devdeck/internal/update"
	"github.com/shadovxw/devdeck/internal/workspace"
	"github.com/shadovxw/devdeck/plugins"
	"github.com/shadovxw/devdeck/sdk"
	"github.com/shadovxw/devdeck/web"
)

// Server is a running devdeck: everything it owns, and how to stop it.
type Server struct {
	// Config is what it was started with.
	Config config.Config

	echo     *echo.Echo
	db       *store.Store
	logStore *logs.Store
	logSink  *logs.Sink
	sup      *supervisor.Supervisor
	tunnels  *remote.Tunnels
	flows    *flow.Runner
	done     chan error
	uiHead   string
	quit     func()
	updates  *update.Checker
	// stopUpdates ends the daily update check (Close).
	stopUpdates context.CancelFunc
}

// Option changes how a Server is built.
type Option func(*Server)

// WithUIHead adds head (script tags) to the end of the <head> of the web app it serves.
// The desktop window uses it to load its runtime into the page.
func WithUIHead(head string) Option { return func(s *Server) { s.uiHead = head } }

// WithQuit is how devdeck closes itself: after starting an update's installer, the API calls it.
// The window passes its Quit; devdeck serve passes the cancel of its context.
func WithQuit(quit func()) Option { return func(s *Server) { s.quit = quit } }

// New opens everything and builds the HTTP handler. Nothing listens until Start.
func New(ctx context.Context, cfg config.Config, version string, opts ...Option) (*Server, error) {
	db, err := store.Open(ctx, filepath.Join(cfg.DataDir, "state.db"))
	if err != nil {
		return nil, err
	}
	s := &Server{Config: cfg, db: db}
	for _, o := range opts {
		o(s)
	}
	if err := s.build(version); err != nil {
		_ = db.Close()
		return nil, err
	}
	// Check for a newer release shortly after start and once a day (Settings → About can turn it off).
	updCtx, stopUpdates := context.WithCancel(ctx)
	s.stopUpdates = stopUpdates
	go s.updates.Run(updCtx)
	return s, nil
}

func (s *Server) build(version string) error {
	cfg := s.Config
	registry, err := plugins.NewRegistry()
	if err != nil {
		return err
	}
	bus := events.NewBus()
	guard, err := api.NewGuard(cfg.Addr, cfg.ExtraOrigins)
	if err != nil {
		return err
	}
	s.logStore, err = logs.Open(logs.Options{
		Dir:           cfg.LogDir,
		RetentionDays: cfg.LogRetentionDays,
		MaxBytes:      int64(cfg.LogMaxMB) << 20,
		Settings:      logs.SQLSettings{DB: s.db.DB},
	})
	if err != nil {
		return err
	}
	s.logSink = logs.NewSink(s.logStore, bus)
	s.sup = supervisor.New(supervisor.Options{
		Bus:     bus,
		Plugins: registry,
		BinDir:  filepath.Join(cfg.DataDir, "bin"),
		Logs:    s.logSink,
	})
	workspaces := &workspace.Manager{
		Dir:         cfg.WorkspacesDir,
		ExamplesDir: cfg.ExamplesDir,
		ScanRoots:   cfg.ScanRoots,
		Plugins:     func() []string { return pluginIDs(registry) },
	}
	s.flows = flow.New(s.db.DB)
	// Remote hosts: their tokens in the OS keychain, their SSM tunnels opened when needed.
	s.tunnels = &remote.Tunnels{}

	s.echo = echo.New()
	s.echo.HideBanner = true
	s.echo.HidePort = true
	s.updates = update.NewChecker(version, cfg.DataDir)
	api.Register(s.echo, api.Deps{
		Version:      version,
		Bus:          bus,
		Guard:        guard,
		Hub:          api.NewHub(bus, guard.OriginHosts(), log.Logger),
		Plugins:      registry,
		Supervisor:   s.sup,
		Logs:         s.logStore,
		GitX:         gitx.NewService(cfg.DataDir, exePath()),
		Docker:       dockerx.NewService(cfg.DataDir, os.Executable, s.db.DB),
		Flows:        s.flows,
		FolderPicker: dialog.PickFolder,
		Workspaces:   workspaces,
		Hosts:        &remote.Hosts{Workspaces: workspaces, Secrets: secrets.NewKeyring(), Tunnels: s.tunnels},
		// What Claude Code's connector may read is switched on and off on the Claude access page.
		Claude: api.NewClaude(s.db.DB, filepath.Join(cfg.DataDir, "claude-access.yaml")),
		// The themes a person made on the Appearance page.
		Themes: api.NewThemes(s.db.DB),
		// Whether a newer release is out (Settings → About). Development builds never ask.
		Updates: s.updates,
		Quit:    s.quit,
		// The Health page's fixes that change this computer; each is confirmed there first.
		InstallTool:   doctor.Winget(),
		ConnectClaude: mcp.Connect,
		UI:            webui.HandlerWithHead(s.uiHead),
	})
	return nil
}

// Handler is the whole HTTP surface, for a caller that serves it itself.
func (s *Server) Handler() http.Handler { return s.echo }

// ErrAddrInUse means something already listens on the configured address.
var ErrAddrInUse = errors.New("the address is already in use")

// Start listens on the configured address and serves in the background. When it
// returns without an error the server is accepting connections. A serving error later
// arrives on Done.
func (s *Server) Start(version string) error {
	ln, err := net.Listen("tcp", s.Config.Addr)
	if err != nil {
		if errors.Is(err, syscall.EADDRINUSE) || strings.Contains(strings.ToLower(err.Error()), "only one usage") {
			return ErrAddrInUse
		}
		return err
	}
	// Only now is it certain that no other devdeck uses this database, so runs it left open are really over.
	if err := s.flows.Interrupt(); err != nil {
		log.Warn().Err(err).Msg("flow runs from last time couldn't be closed")
	}
	s.echo.Listener = ln
	s.done = make(chan error, 1)
	log.Info().Str("addr", ln.Addr().String()).Str("data", s.Config.DataDir).Str("version", version).Msg("devdeck listening")
	go func() {
		if err := s.echo.Start(""); err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.done <- err
		}
	}()
	return nil
}

// Done receives an error if serving stops on its own. It is nil before Start.
func (s *Server) Done() <-chan error { return s.done }

// Run listens until ctx ends or serving fails, then shuts down.
func (s *Server) Run(ctx context.Context, version string) error {
	if err := s.Start(version); err != nil {
		_ = s.Close()
		return err
	}
	var err error
	select {
	case err = <-s.done:
	case <-ctx.Done():
	}
	log.Info().Msg("shutting down")
	if cerr := s.Close(); err == nil {
		err = cerr
	}
	return err
}

// Close stops what devdeck started first, so closing it leaves no processes behind, then
// everything it opened. It is safe to call once.
func (s *Server) Close() error {
	if s.stopUpdates != nil {
		s.stopUpdates()
	}
	stopCtx, stopCancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer stopCancel()
	s.flows.Close()
	s.sup.StopAll(stopCtx)
	s.tunnels.Close()
	// Everything the services printed is stored and on disk before devdeck exits.
	s.logSink.Close()
	if err := s.logStore.Close(); err != nil {
		log.Warn().Err(err).Msg("closing the service logs")
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := s.echo.Shutdown(shutdownCtx)
	if cerr := s.db.Close(); err == nil {
		err = cerr
	}
	return err
}

// Running is how many stacks devdeck is running now.
func (s *Server) Running() int { return len(s.sup.List()) }

// SetLogLevel applies the configured level to the global logger.
func SetLogLevel(cfg config.Config) { zerolog.SetGlobalLevel(cfg.LogLevel) }

// pluginIDs lists the installed plugins, so flows naming others get a warning.
func pluginIDs(reg *sdk.Registry) []string {
	list := reg.List()
	ids := make([]string, len(list))
	for i, p := range list {
		ids[i] = p.Manifest().ID
	}
	return ids
}

// exePath is where this program is, for git to run as its credential helper. When it can't
// be told, git accounts still work except for the helper setup, which then refuses.
func exePath() string {
	p, err := os.Executable()
	if err != nil {
		return ""
	}
	return p
}
