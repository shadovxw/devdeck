package demo

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strconv"
	"sync"
	"time"

	"github.com/rs/zerolog"
)

const (
	maxOrders = 20 // the oldest go first, so a demo left running doesn't grow
	packEvery = 2 * time.Second
)

var items = []string{"Keyboard", "Notebook", "Coffee beans", "Desk lamp", "Headphones"}

// Command runs one of the demo's services until ctx ends and returns the exit code. args excludes Arg.
func Command(ctx context.Context, args []string, out, errw io.Writer) int {
	usage := func() int {
		_, _ = fmt.Fprintln(errw, "Usage: devdeck", Arg, "<web|api|worker> [--port <port>] [--api <port>]")
		return 2
	}
	if len(args) == 0 {
		return usage()
	}
	fs := flag.NewFlagSet(Arg, flag.ContinueOnError)
	fs.SetOutput(errw)
	port := fs.Int("port", 0, "the port to listen on")
	api := fs.Int("api", 0, "the port of the API")
	if err := fs.Parse(args[1:]); err != nil {
		return 2
	}
	log := zerolog.New(out).With().Timestamp().Logger()
	var err error
	switch args[0] {
	case "api":
		err = serve(ctx, log, *port, (&shop{log: log}).handler())
	case "web":
		err = serve(ctx, log, *port, page(log, *api))
	case "worker":
		work(ctx, log, apiURL(*api), packEvery)
	default:
		return usage()
	}
	if err != nil {
		log.Error().Err(err).Msg("stopped")
		return 1
	}
	return 0
}

func apiURL(port int) string {
	return "http://" + net.JoinHostPort("127.0.0.1", strconv.Itoa(port))
}

// serve listens on this computer only.
func serve(ctx context.Context, log zerolog.Logger, port int, h http.Handler) error {
	srv := &http.Server{Addr: net.JoinHostPort("127.0.0.1", strconv.Itoa(port)), Handler: h, ReadHeaderTimeout: 5 * time.Second}
	stop := context.AfterFunc(ctx, func() { _ = srv.Close() })
	defer stop()
	log.Info().Int("port", port).Msg("listening")
	if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

type order struct {
	ID     int    `json:"id"`
	Item   string `json:"item"`
	Packed bool   `json:"packed"`
}

// shop is the API: a list of orders, kept in memory.
type shop struct {
	log    zerolog.Logger
	mu     sync.Mutex
	last   int
	orders []order
}

func (s *shop) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", healthy)
	mux.HandleFunc("GET /orders", func(w http.ResponseWriter, _ *http.Request) {
		s.mu.Lock()
		defer s.mu.Unlock()
		writeJSON(w, http.StatusOK, append([]order{}, s.orders...))
	})
	mux.HandleFunc("POST /orders", func(w http.ResponseWriter, _ *http.Request) {
		s.mu.Lock()
		defer s.mu.Unlock()
		s.last++
		o := order{ID: s.last, Item: items[s.last%len(items)]}
		s.orders = append(s.orders, o)
		if len(s.orders) > maxOrders {
			s.orders = s.orders[1:]
		}
		s.log.Info().Int("order", o.ID).Str("item", o.Item).Msg("order placed")
		writeJSON(w, http.StatusCreated, o)
	})
	// packs the oldest order that is waiting; 204 when there is none
	mux.HandleFunc("POST /pack", func(w http.ResponseWriter, _ *http.Request) {
		s.mu.Lock()
		defer s.mu.Unlock()
		for i := range s.orders {
			if !s.orders[i].Packed {
				s.orders[i].Packed = true
				writeJSON(w, http.StatusOK, s.orders[i])
				return
			}
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /fail", func(w http.ResponseWriter, _ *http.Request) {
		s.log.Error().Err(errors.New("card declined")).Int("status", http.StatusInternalServerError).Msg("payment failed (you asked for this error)")
		writeJSON(w, http.StatusInternalServerError, map[string]string{"message": "payment failed"})
	})
	return mux
}

// page is the shop's page, with the API behind /api.
func page(log zerolog.Logger, api int) http.Handler {
	target, _ := url.Parse(apiURL(api)) // made from a number, so it always parses
	proxy := httputil.NewSingleHostReverseProxy(target)
	proxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		log.Error().Err(err).Str("path", r.URL.Path).Msg("the API didn't answer")
		w.WriteHeader(http.StatusBadGateway)
	}
	html := []byte(text("page.html"))
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", healthy)
	mux.Handle("/api/", http.StripPrefix("/api", proxy))
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, _ *http.Request) {
		log.Info().Msg("page opened")
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(html)
	})
	return mux
}

// work packs a waiting order every so often.
func work(ctx context.Context, log zerolog.Logger, api string, every time.Duration) {
	log.Info().Msg("waiting for orders")
	client := &http.Client{Timeout: 5 * time.Second}
	tick := time.NewTicker(every)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
		o, err := pack(ctx, client, api)
		switch {
		case ctx.Err() != nil:
			return
		case err != nil:
			log.Warn().Err(err).Msg("couldn't ask the API for orders")
		case o != nil:
			log.Info().Int("order", o.ID).Str("item", o.Item).Msg("order packed")
		}
	}
}

func pack(ctx context.Context, client *http.Client, api string) (*order, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, api+"/pack", nil)
	if err != nil {
		return nil, err
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode == http.StatusNoContent {
		return nil, nil
	}
	var o order
	return &o, json.NewDecoder(res.Body).Decode(&o)
}

func healthy(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
