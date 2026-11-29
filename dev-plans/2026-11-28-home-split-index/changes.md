# Changes

## 2026-11-29: H1 built in the app
- `pages/home/Launcher.tsx` and the new `LaunchMenu.tsx`: the split layout and the menu, in place of the orbit and its legend. `launch.ts`: `menuGroups` replaces the orbit's maths and the unused launch tiles. `thread.ts`: the path from the orb to the selected row.
- `design/DotLens.tsx` with its maths in `dot-lens.ts`: the lens, our own 2D canvas.
- The orb takes a pixel-ratio limit, 1.5 for Home.
- `design/pieces.css`: the orbit's styles are replaced.
- Found in the browser and fixed: the thread's full-page drawing made the lens treat the whole screen as text, so it never showed; and sub-page buttons covered "Connections" at several widths (the selected name now grows less on those rows, with smaller buttons).
- Tests: the orbit's are replaced by tests for the menu groups, selection by pointer, arrows and numbers, sub-pages, the thread path and the lens maths.

## 2026-11-29: no diamonds
- The owner does not like the diamonds. Removed all of them from the mockup: the row markers, the one where the thread met the bar, the one beside the state line, and those in the Plain menu (now small dots). The Marker switch keeps Line (default) and Dots.

## 2026-11-28: mockup
- The owner did not like the hollow diamonds on the menu rows. Added a Marker switch: Line (new default: only the selected page is marked, by a short bright stretch of the rail), Dots, One diamond, and Before. All but Before also drop the small diamond where the thread meets the bar. The choice is still open.
- Fixed: the group rails showed through during the intro.
- Added a richer menu after the owner found the list too simple: selection bar and thread to the orb, group rails and blurbs, sub-pages, shortcuts and keyboard control. A Menu switch keeps the plain list for comparison. Everything it shows comes from `nav.ts` and `shortcuts.ts`.
- Windows 901–1280px wide give the menu more room, so sub-pages don't cover a page's name.
- Added `mockup.html`, a standalone page for the split-index Home, so it can be judged before the real Home changes.
- The dot lens is written from scratch in Canvas 2D. The React Bits Dot Field it takes the idea from uses WebGL2, which would be a second WebGL context next to the orb. No React Bits code is copied.
- The orb in the mockup is a 2D stand-in for the app's WebGL orb.
- The fonts come from Google Fonts so the file opens on its own; the app keeps its bundled fonts.
- Short windows (780px high or less) use tighter rows so the whole list fits.
- Added the intro the owner described: the orb forms in the centre, moves left, then the page fades in. The logo and the forming particles are a simpler stand-in for the app's 3D intro; only the order and the timing are being judged. Its dots are drawn bigger while the orb is small in the centre.
