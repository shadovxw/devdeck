# Changes

## 2026-11-29: the window fits the screen, and Home is centred
- `internal/desktop/state.go`: `State` (size and maximised), `fit`, `closing`; the smaller least size. Table tests for each, including a `window.json` from before.
- `internal/desktop/screen_windows.go` (and `screen_other.go`): the usable area in scaled units. `window.go` fits the window and sets how it starts. `sonar-project.properties`: the Win32 file is left out of coverage, as `window.go` is.
- `web/src/design/pieces.css`: Home's block is centred and scales; `--label` replaces the repeated label column widths.
- `web/src/app/Shell.tsx`: the wider page limit.
- Found in the browser and fixed: with a narrower least width for the menu, a hint wrapped and "Overview" crowded its hint at 1536×816. The least is 700px, as wide as the menu was.
- Checked in the browser at 1093×566, 1280×672, 1536×816, 1707×1019, 2000×1108 and 2560×1392 (dark): Home's side spaces differ by at most 16px, all of it is on screen, and no hint wraps or is crowded. 820×900 (one column) and Paper at 1536×816 looked at. 29 other routes have no sideways scrolling at 1093×566 and 2560×1392 (Paper).
- The screen's scale is the one it has now (`GetDpiForMonitor`), as Wails uses, not the one from sign-in. Read on a 2560×1600 screen at 125%: 2048×1232, as expected.
- All 29 routes at 800×540, the new least size, with the sidebar closed and open. Found and fixed: with it open, a project page's tabs ran 151px off the side; they now wrap. At 2000×1108 (dark), the project page, Projects, Stacks, Logs and Docs were looked at; Docs keeps its narrower text.
- Desktop build compiles (`-tags desktop,production`). **Not yet seen:** the real window on a scaled screen. `golangci-lint` isn't installed here, so CI runs it first.
