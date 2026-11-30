# Fit any screen

## Why
- On a friend's PC the desktop window opened bigger than the screen. It started at a fixed 1400×900, which display scaling multiplies (at 150%: 2100×1350 pixels), and nothing checked the screen.
- Closing while maximised saved the maximised size, so the next start was a normal window that large.
- Home's two sides were pinned to the left with a menu that stopped at 700px, so on a wide screen the spare space was all on the right.

## Window
- `window.json` also holds `maximised`. With nothing saved, the window starts maximised.
- The size is fitted to the screen's usable area **before the window is made**. Windows is asked for it directly (`screen_windows.go`), because Wails can only describe screens once there is a window, and it shows the window while its page-ready callback still runs, so resizing there would race with maximising. Only the main screen is read.
- A size that doesn't fit shrinks to 9/10 of the area. The least size is 800×540 (was 960×640), and lower still on a smaller screen.
- A maximised window keeps its earlier normal size; a minimised one changes nothing.

## Home
- The orb's side (`--list`) and the menu (`--col`) are one block, centred (`--inset`). Both grow with the window up to 1100px and 900px; the orb's side is also no wider than the window is tall.
- The greeting, names, hints and labels grow only where the window is both wider and taller than a laptop's.

## Other pages
- The page's width limit grows with the window, from 1440px to at most 1920px, still centred.

## Not covered
- A window on a second screen is fitted to the main screen when it next starts.
- The size kept for a window closed while maximised is the one it **started** with, so resizing, then maximising, then closing loses that resize.
- The size used for each start is written to `app.log` ("window size": the screen's usable area, the saved size and the size used), to help with a PC that still looks wrong.
