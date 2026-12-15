# Matrix Junction backdrop: changes

ThreeUI `LaserCollection` (variant `matrix-field`, default props) is the wallpaper on every page except Home.

- `web/src/components/threeui/shaders/`: ThreeUI's registered files, from `threeui.com/source-code/matrix-field.json` (SHA-256 checked).
  - `NeuformBatchEffects.tsx` is cut down to the Matrix Field effect: the bundle ships only `matrix-field.html`, so the other effects' imports could not resolve.
  - Added to its injected script: a `devdeck-pointer` message that replays a `mousemove` inside the iframe.
- `web/src/components/threeui/LaserBackdrop.tsx`: fixed, `-z-10`, no pointer events; relays page pointer moves into the iframe.
- `web/src/app/Shell.tsx`: renders it unless the route is Home.
- `web/eslint.config.js`: ignores the vendored `shaders/` folder.

- `matrix-field.html`: removed the Tailwind, iconify and GSAP CDN scripts, the Google Fonts links, the Supabase image overlay and the GSAP reveal script. Only `#glcanvas` is shown by the effect, so nothing visible changes; the WebGL script is untouched. The page makes no external requests (CI's no-CDN rule).
- `web/src/design/looks.css`: the top bar is transparent with a `blur(16px)` backdrop so the wallpaper runs behind it, and the solid fade edge under it is removed.
- The backdrop is blurred (`blur-sm`, 8px) and oversized by 32px per side so the blur has no soft edges.
- `web/src/design/pieces.css`: on Overview (`data-ui="overview"`) the cards have a transparent background and, with Effects on, a soft black shadow (`box-shadow`).
- `OverviewPage.tsx`, `overview/Board.tsx`: the card rows are `auto-fit` grids with a minimum card width (24rem for pairs, 14rem for the Machine columns), so cards wrap instead of squeezing.
- `web/src/design/pieces.css`: the Overview cards lose their accent tick (top left).
- Overview review fixes (UI only; the server side is in `todo.md`):
  - `Board.tsx`: the top strip shows a quiet "Checking what needs you…" line, then the Health counters as soon as they arrive ("Still checking repositories…" under them); Branches and Features show a text line while loading; empty and error text is Inter (`text-ink-2`), not mono.
  - `charts.tsx`: sparklines spread a short history across the width, draw a baseline and say "Collecting…".
  - `OverviewPage.tsx`: Stack and Docker stack at the left with Machine beside them (fills the screen); Docker's empty state has a "Check in Health" link; "–" in Containers has a tooltip.
  - `pieces.css`: cards are a 40% glass step (was fully transparent) so they separate from the page; Overview labels use `--ink-2`.
  - `LaserBackdrop.tsx`: wallpaper at 40% opacity so the beam doesn't fight the text.
- Stack and Docker share the left column height equally (flex-1) so it ends level with Machine; the disk donut is 176px (`Donut` takes a `size`, default 112) with a larger centre number.
- Calm wallpaper (Overview review, motion):
  - `LaserBackdrop.tsx`: still by default. Only with Effects Full and no reduced-motion setting (devdeck's or the system's) it drifts, at speed 0.2 (about a 12 s pulse, a minute's drift). A still wallpaper is held after 1.5 s, so it costs no GPU, and the cursor relay is off.
  - `NeuformBatchEffects.tsx`: the injected script takes a `devdeck-motion` message that holds or releases `requestAnimationFrame`.
  - `looks.css`: the body is transparent on every page but Home, so the wallpaper shows with Effects off (it was painted over before).
  - `Board.tsx`, `pieces.css`: the Needs attention card glows once (warning or critical colour) when something needs you, only with Effects Full and no reduced motion. It is the page's only motion.
- `pieces.css`: the Overview cards use a black-tinted version of the Vitra glass look (black gradient fill, `blur(14px) saturate(160%)`, no edge, a faint top-left sheen; a black `box-shadow` round it only with Effects on). Not taken from Vitra: the water ripple filter, tilt, spinning rim and glare.
- The Overview cards are square again (radius 0).
