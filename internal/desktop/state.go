// Package desktop is devdeck's own window: `devdeck app` starts the server and shows
// its web app in a native window, so devdeck opens like any other program. The window
// itself (Wails) is built only with -tags desktop; this file and loader.go are plain Go.
package desktop

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// Window sizes: where a window starts, and the least it can shrink to. They are in
// scaled units (pixels at 100% display scaling). The web app is one column below
// 900 wide or 560 tall, so the minimum may be smaller than both.
const (
	DefaultWidth, DefaultHeight = 1400, 900
	MinWidth, MinHeight         = 800, 540
)

// Size is a window's size in scaled units.
type Size struct {
	Width  int `json:"width"`
	Height int `json:"height"`
}

// State is how the window was left: its size when not maximised, and whether it was.
type State struct {
	Size
	Maximised bool `json:"maximised"`
}

// clamp keeps a remembered size usable: not below the minimum, not absurdly large.
func (s Size) clamp() Size {
	s.Width = min(max(s.Width, MinWidth), 10000)
	s.Height = min(max(s.Height, MinHeight), 10000)
	return s
}

// fit makes a window fit the screen's usable area (the screen without the taskbar). A
// size from a bigger screen, or the default on a small or scaled-up one, shrinks to
// leave a margin around it. The least size shrinks too on a screen smaller than it.
// An area of zero means the screen couldn't be read, and nothing changes.
func fit(s, area Size) (size, least Size) {
	least = Size{MinWidth, MinHeight}
	if area.Width <= 0 || area.Height <= 0 {
		return s, least
	}
	if s.Width > area.Width {
		s.Width = area.Width * 9 / 10
	}
	if s.Height > area.Height {
		s.Height = area.Height * 9 / 10
	}
	return s, Size{min(least.Width, s.Width), min(least.Height, s.Height)}
}

// closing is what to remember about a window that closes. A maximised or minimised
// window's size isn't one to restore to, so the earlier size is kept.
func closing(prev State, now Size, maximised, minimised bool) State {
	switch {
	case minimised: // how it was before it was minimised isn't known
		return prev
	case maximised:
		prev.Maximised = true
		return prev
	}
	return State{Size: now}
}

func statePath(dataDir string) string { return filepath.Join(dataDir, "window.json") }

// LoadState is how the window was when it was last closed. With nothing saved, the
// window starts maximised, which fits any screen.
func LoadState(dataDir string) State {
	def := State{Size: Size{DefaultWidth, DefaultHeight}, Maximised: true}
	data, err := os.ReadFile(statePath(dataDir))
	if err != nil {
		return def
	}
	var s State
	if json.Unmarshal(data, &s) != nil || s.Width == 0 || s.Height == 0 {
		return def
	}
	s.Size = s.clamp()
	return s
}

// SaveState remembers the window for the next start. A failure is ignored: it only
// means the window opens as on the first run next time.
func SaveState(dataDir string, s State) {
	s.Size = s.clamp()
	data, err := json.Marshal(s)
	if err != nil {
		return
	}
	_ = os.MkdirAll(dataDir, 0o700)
	_ = os.WriteFile(statePath(dataDir), data, 0o600)
}
