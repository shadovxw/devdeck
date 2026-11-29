//go:build desktop

package desktop

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"

	"github.com/rs/zerolog"
	"github.com/rs/zerolog/log"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/runtime"

	"github.com/shadovxw/devdeck/internal/config"
	"github.com/shadovxw/devdeck/internal/server"
)

// DefaultToWindow: the desktop build opens its window when started with no command.
const DefaultToWindow = true

// runtimeHead loads the window's runtime (move, minimise, maximise, close) into the page.
// The window itself serves these two files at wails.localhost, whatever page it shows.
// It lives here, with its only user, so a build without -tags desktop (lint) doesn't see it unused.
const runtimeHead = `<script src="http://wails.localhost/wails/ipc.js"></script><script src="http://wails.localhost/wails/runtime.js"></script>`

// Run starts devdeck and shows it in its own window, until the window is closed. When a
// devdeck server already answers on the address (devdeck serve is running), the window
// shows that one and leaves it running when it closes.
func Run(ctx context.Context, cfg config.Config, version string) error {
	// There is no terminal behind the window: the log goes to a file.
	logPath := filepath.Join(cfg.DataDir, "app.log")
	_ = os.MkdirAll(cfg.DataDir, 0o700)
	trimLog(logPath, 5<<20)
	if f, err := os.OpenFile(logPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600); err == nil { // #nosec G304 -- devdeck's own data folder
		defer func() { _ = f.Close() }()
		log.Logger = zerolog.New(f).With().Timestamp().Logger()
	}
	server.SetLogLevel(cfg)

	var srv *server.Server
	// The window's context, once it has started: what quitting (after an update's installer starts) needs.
	var wctxHeld atomic.Pointer[context.Context]
	quit := func() {
		if c := wctxHeld.Load(); c != nil {
			runtime.Quit(*c)
		}
	}
	var closeOnce sync.Once
	closeServer := func() {
		closeOnce.Do(func() {
			if srv != nil {
				if err := srv.Close(); err != nil {
					log.Warn().Err(err).Msg("closing devdeck")
				}
			}
		})
	}
	if isDevdeck(cfg.Addr) {
		log.Info().Str("addr", cfg.Addr).Msg("a devdeck server is already running: the window uses it")
	} else {
		var err error
		if srv, err = server.New(ctx, cfg, version, server.WithUIHead(runtimeHead), server.WithQuit(quit)); err != nil {
			return err
		}
		if err := srv.Start(version); err != nil {
			_ = srv.Close()
			if err == server.ErrAddrInUse {
				return fmt.Errorf("something else is using %s: stop it, or set DEVDECK_ADDR to another address", cfg.Addr)
			}
			return err
		}
	}

	// The window is fitted to this screen before it opens, so it is never bigger than the
	// screen, also not when it is restored from maximised.
	state := LoadState(cfg.DataDir)
	var least Size
	area, saved := workArea(), state.Size
	state.Size, least = fit(saved, area)
	log.Info().Any("screen", area).Any("saved", saved).Any("size", state.Size).Bool("maximised", state.Maximised).Msg("window size")
	startState := options.Normal
	if state.Maximised {
		startState = options.Maximised
	}
	var wctx context.Context
	err := wails.Run(&options.App{
		Title:            "devdeck",
		Width:            state.Width,
		Height:           state.Height,
		MinWidth:         least.Width,
		MinHeight:        least.Height,
		WindowStartState: startState,
		// No system title bar: the web app draws its own top bar, which is also the part you
		// drag, with the window buttons beside the theme switch. Wails still gives the window
		// its shadow, snapping and edge resizing.
		Frameless: srv != nil,
		// The page comes from the server's address, so that is the origin allowed to use
		// the window's runtime (move, minimise, maximise, close).
		BindingsAllowedOrigins: serverURL(cfg.Addr),
		// (When the window uses a devdeck that was already running, that server's page has no
		// runtime and no window buttons, so the window keeps its system title bar.)
		// The window opens the server's own address, so the app behaves exactly as in a browser.
		AssetServer:      &assetserver.Options{Handler: loaderHandler(serverURL(cfg.Addr))},
		BackgroundColour: &options.RGBA{R: 18, G: 23, B: 27, A: 1},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: instanceKey(cfg.Addr),
			// A second click on the icon brings the window that is already open forward.
			OnSecondInstanceLaunch: func(options.SecondInstanceData) {
				if wctx == nil {
					return
				}
				runtime.WindowUnminimise(wctx)
				runtime.Show(wctx)
			},
		},
		OnStartup: func(c context.Context) {
			wctx = c
			wctxHeld.Store(&c)
		},
		OnBeforeClose: func(c context.Context) bool {
			w, h := runtime.WindowGetSize(c)
			SaveState(cfg.DataDir, closing(state, Size{Width: w, Height: h}, runtime.WindowIsMaximised(c), runtime.WindowIsMinimised(c)))
			return false // close
		},
		OnShutdown: func(context.Context) { closeServer() },
	})
	closeServer()
	return err
}
