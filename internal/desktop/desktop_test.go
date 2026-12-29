package desktop

import (
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStateIsRememberedAndKeptUsable(t *testing.T) {
	dir := t.TempDir()
	first := State{Size: Size{DefaultWidth, DefaultHeight}, Maximised: true}
	if got := LoadState(dir); got != first {
		t.Errorf("nothing saved = %+v", got)
	}
	for _, want := range []State{{Size: Size{1600, 1000}}, {Size: Size{1200, 700}, Maximised: true}} {
		SaveState(dir, want)
		if got := LoadState(dir); got != want {
			t.Errorf("saved %+v = %+v", want, got)
		}
	}
	// a window dragged tiny, or a file that makes no sense, never gives an unusable window
	SaveState(dir, State{Size: Size{100, 100}})
	if got := LoadState(dir); got.Size != (Size{MinWidth, MinHeight}) {
		t.Errorf("tiny = %+v", got)
	}
	SaveState(dir, State{Size: Size{99999, 99999}})
	if got := LoadState(dir); got.Width > 10000 || got.Height > 10000 {
		t.Errorf("huge = %+v", got)
	}
	for text, want := range map[string]State{
		"not json":               first,
		`{"width":0,"height":0}`: first,
		"":                       first,
		// the file as earlier versions wrote it
		`{"width":1300,"height":800}`: {Size: Size{1300, 800}},
	} {
		if err := os.WriteFile(filepath.Join(dir, "window.json"), []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
		if got := LoadState(dir); got != want {
			t.Errorf("%q = %+v", text, got)
		}
	}
}

func TestFit(t *testing.T) {
	def, least := Size{DefaultWidth, DefaultHeight}, Size{MinWidth, MinHeight}
	for _, c := range []struct {
		name              string
		size, area        Size
		want, wantMinimum Size
	}{
		{"fits a big screen", def, Size{2560, 1392}, def, least},
		{"exactly the area", Size{1536, 816}, Size{1536, 816}, Size{1536, 816}, least},
		{"1920x1080 at 150%", def, Size{1280, 672}, Size{1152, 604}, least},
		{"only too tall", def, Size{1707, 912}, Size{1400, 900}, least},
		{"1366x768 at 125%", def, Size{1093, 566}, Size{983, 509}, Size{800, 509}},
		{"1366x768 at 150%", def, Size{910, 464}, Size{819, 417}, Size{800, 417}},
		{"unreadable screen", def, Size{}, def, least},
	} {
		got, minimum := fit(c.size, c.area)
		if got != c.want || minimum != c.wantMinimum {
			t.Errorf("%s: fit(%v, %v) = %v, %v; want %v, %v", c.name, c.size, c.area, got, minimum, c.want, c.wantMinimum)
		}
	}
}

func TestClosing(t *testing.T) {
	normal := State{Size: Size{1200, 700}}
	maximised := State{Size: Size{1200, 700}, Maximised: true}
	screen := Size{1936, 1048}
	for _, c := range []struct {
		name                 string
		prev                 State
		now                  Size
		isMaximised, isSmall bool
		want                 State
	}{
		{"resized", maximised, Size{1300, 750}, false, false, State{Size: Size{1300, 750}}},
		{"maximised keeps the earlier size", normal, screen, true, false, maximised},
		{"minimised keeps everything", maximised, Size{160, 28}, false, true, maximised},
	} {
		if got := closing(c.prev, c.now, c.isMaximised, c.isSmall); got != c.want {
			t.Errorf("%s = %+v, want %+v", c.name, got, c.want)
		}
	}
}

func TestLoaderSendsTheWindowToTheServer(t *testing.T) {
	rec := httptest.NewRecorder()
	loaderHandler("http://127.0.0.1:7070").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	body := rec.Body.String()
	if rec.Code != 200 || !strings.Contains(body, `url=http://127.0.0.1:7070`) || !strings.Contains(body, `location.replace("http://127.0.0.1:7070")`) {
		t.Errorf("loader = %d %q", rec.Code, body)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("the loader must not be cached: %q", rec.Header().Get("Cache-Control"))
	}
}

func TestInstanceKeyIsPerAddress(t *testing.T) {
	a, b := instanceKey("127.0.0.1:7070"), instanceKey("127.0.0.1:7099")
	if a == b || a != "com.shadovxw.devdeck.127.0.0.1-7070" {
		t.Errorf("keys %q %q", a, b)
	}
	if strings.ContainsAny(instanceKey("[::1]:7070"), ":[]/\\") {
		t.Errorf("a lock name has no separators: %q", instanceKey("[::1]:7070"))
	}
}

// The installer waits for the devdeck on the default address by the name of its lock.
func TestInstallerKnowsTheLock(t *testing.T) {
	iss, err := os.ReadFile(filepath.Join("..", "..", "installer", "devdeck.iss"))
	if err != nil {
		t.Fatal(err)
	}
	if want := `#define InstanceKey "` + instanceKey("127.0.0.1:7070") + `"`; !strings.Contains(string(iss), want) {
		t.Errorf("installer/devdeck.iss needs %s", want)
	}
}

func TestIsDevdeck(t *testing.T) {
	devdeck := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/health" {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"status":"ok"}`))
			return
		}
		http.NotFound(w, r)
	}))
	defer devdeck.Close()
	other := httptest.NewServer(http.NotFoundHandler())
	defer other.Close()
	addr := func(s *httptest.Server) string { return strings.TrimPrefix(s.URL, "http://") }

	if !isDevdeck(addr(devdeck)) {
		t.Error("a devdeck server")
	}
	if isDevdeck(addr(other)) {
		t.Error("something else on the port is not devdeck")
	}
	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	free := ln.Addr().String()
	_ = ln.Close()
	if isDevdeck(free) {
		t.Error("nothing listening")
	}
	if serverURL("127.0.0.1:7070") != "http://127.0.0.1:7070" {
		t.Error("serverURL")
	}
}

func TestTrimLog(t *testing.T) {
	p := filepath.Join(t.TempDir(), "app.log")
	if err := os.WriteFile(p, []byte(strings.Repeat("x", 100)), 0o600); err != nil {
		t.Fatal(err)
	}
	trimLog(p, 1000)
	if _, err := os.Stat(p); err != nil {
		t.Error("a small log stays")
	}
	trimLog(p, 50)
	if _, err := os.Stat(p); err == nil {
		t.Error("a log past the limit starts over")
	}
	trimLog(filepath.Join(t.TempDir(), "none.log"), 1) // no file is fine
}

func TestWithoutTheDesktopTagThereIsNoWindow(t *testing.T) {
	// the default build (tests, CI, the Linux agent) says how to get one
	if err := Run(t.Context(), configForTest(), "test"); err == nil || !strings.Contains(err.Error(), "-tags desktop") {
		t.Skipf("this build has a window: %v", err)
	}
}
