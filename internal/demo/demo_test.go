package demo

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/rs/zerolog"

	"github.com/shadovxw/devdeck/internal/workspace"
)

func TestCreateMakesAProjectWithNothingWrong(t *testing.T) {
	m := &workspace.Manager{Dir: t.TempDir()}
	sum, err := Create(m)
	if err != nil {
		t.Fatal(err)
	}
	if sum.ID != Name || sum.Source != workspace.SourceLocal || sum.Stacks != 1 {
		t.Errorf("summary = %+v", sum)
	}
	d, err := m.Get(Name)
	if err != nil || len(d.Issues) != 0 {
		t.Fatalf("issues = %+v, %v", d.Issues, err)
	}
	if d.Stacks[0].Name != RunMode || len(d.Stacks[0].Services) != 3 {
		t.Errorf("stacks = %+v", d.Stacks)
	}
	readme := filepath.Join(d.Folder, readme)
	if _, err := os.Stat(readme); err != nil {
		t.Error(err)
	}

	// a second time keeps what the user changed
	if err := os.WriteFile(readme, []byte("mine"), 0o600); err != nil {
		t.Fatal(err)
	}
	if sum, err := Create(m); err != nil || sum.ID != Name {
		t.Errorf("again = %+v, %v", sum, err)
	}
	if b, _ := os.ReadFile(readme); string(b) != "mine" {
		t.Errorf("the readme was written over: %q", b)
	}
}

func TestCreateNeedsAFolder(t *testing.T) {
	if _, err := Create(&workspace.Manager{}); err == nil {
		t.Error("created without a folder for projects")
	}
}

// buffer is written by a service while the test reads it.
type buffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (b *buffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.b.Write(p)
}

func (b *buffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.b.String()
}

func call(t *testing.T, method, url string) (int, string) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = res.Body.Close() }()
	b, _ := io.ReadAll(res.Body)
	return res.StatusCode, string(b)
}

func TestAnOrderGoesThroughAllThreeServices(t *testing.T) {
	var out buffer
	log := zerolog.New(&out)
	api := httptest.NewServer((&shop{log: log}).handler())
	defer api.Close()
	u, _ := url.Parse(api.URL)
	port, _ := strconv.Atoi(u.Port())
	web := httptest.NewServer(page(log, port))
	defer web.Close()

	if code, body := call(t, http.MethodGet, web.URL+"/"); code != http.StatusOK || !strings.Contains(body, "Demo shop") {
		t.Errorf("page = %d %s", code, body)
	}
	if code, _ := call(t, http.MethodPost, web.URL+"/api/orders"); code != http.StatusCreated {
		t.Errorf("order = %d", code)
	}
	if code, _ := call(t, http.MethodPost, web.URL+"/api/fail"); code != http.StatusInternalServerError {
		t.Errorf("fail = %d", code)
	}

	ctx, cancel := context.WithCancel(t.Context())
	done := make(chan struct{})
	go func() { work(ctx, log, api.URL, 5*time.Millisecond); close(done) }()
	for end := time.Now().Add(5 * time.Second); !strings.Contains(out.String(), "order packed") && time.Now().Before(end); {
		time.Sleep(5 * time.Millisecond)
	}
	cancel()
	<-done
	for _, want := range []string{"page opened", "order placed", "payment failed", "waiting for orders", "order packed"} {
		if !strings.Contains(out.String(), want) {
			t.Errorf("the logs don't say %q: %s", want, out.String())
		}
	}
	if _, body := call(t, http.MethodGet, web.URL+"/api/orders"); !strings.Contains(body, `"packed":true`) {
		t.Errorf("orders = %s", body)
	}
}

func TestOldOrdersGo(t *testing.T) {
	srv := httptest.NewServer((&shop{log: zerolog.Nop()}).handler())
	defer srv.Close()
	for range maxOrders + 3 {
		call(t, http.MethodPost, srv.URL+"/orders")
	}
	if _, body := call(t, http.MethodGet, srv.URL+"/orders"); strings.Count(body, `"id"`) != maxOrders || strings.Contains(body, `"id":3,`) {
		t.Errorf("orders = %s", body)
	}
}

func TestCommandUsage(t *testing.T) {
	for _, args := range [][]string{nil, {"nope"}, {"web", "--nope"}} {
		var out, errw bytes.Buffer
		if code := Command(t.Context(), args, &out, &errw); code != 2 || errw.Len() == 0 {
			t.Errorf("%v = %d, %q", args, code, errw.String())
		}
	}
}
