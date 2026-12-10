package tracker

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/shadovxw/devdeck/internal/tracker/app"
)

// localFiles stores attachments on the local disk under dir. It replaces the
// Mattermost filestore the original server used; only a local directory is supported.
type localFiles struct {
	dir string
}

// path resolves a store path inside dir and refuses anything that would leave it.
func (l localFiles) path(p string) (string, error) {
	clean := filepath.Clean(filepath.FromSlash(p))
	if filepath.IsAbs(clean) || clean == ".." || strings.HasPrefix(clean, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("file path %q leaves the files folder", p)
	}
	return filepath.Join(l.dir, clean), nil
}

func (l localFiles) Reader(p string) (app.ReadCloseSeeker, error) {
	full, err := l.path(p)
	if err != nil {
		return nil, err
	}
	return os.Open(full)
}

func (l localFiles) FileExists(p string) (bool, error) {
	full, err := l.path(p)
	if err != nil {
		return false, err
	}
	_, err = os.Stat(full)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	return err == nil, err
}

func (l localFiles) CopyFile(oldPath, newPath string) error {
	src, err := l.Reader(oldPath)
	if err != nil {
		return err
	}
	defer src.Close()
	_, err = l.WriteFile(src, newPath)
	return err
}

func (l localFiles) MoveFile(oldPath, newPath string) error {
	from, err := l.path(oldPath)
	if err != nil {
		return err
	}
	to, err := l.path(newPath)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(to), 0o700); err != nil {
		return err
	}
	return os.Rename(from, to)
}

func (l localFiles) WriteFile(r io.Reader, p string) (int64, error) {
	full, err := l.path(p)
	if err != nil {
		return 0, err
	}
	if err := os.MkdirAll(filepath.Dir(full), 0o700); err != nil {
		return 0, err
	}
	f, err := os.OpenFile(full, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return 0, err
	}
	n, err := io.Copy(f, r)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	return n, err
}

func (l localFiles) RemoveFile(p string) error {
	full, err := l.path(p)
	if err != nil {
		return err
	}
	return os.Remove(full)
}
