# Matrix Junction backdrop: changes

> **Removed 2026-12-30:** the owner wanted a plain page. `components/threeui`, its place in `Shell.tsx`, its styles and its
> lint exception are gone; the light page is plain `#ffffff` and the dark one its own plain colour. The glass cards stay.
> The rest of this file is the record of how it was.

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
- `pieces.css`: the project cards (Projects page fan) lose their cyan accent edge (`padding: 0`, no gradient frame); the cut corners stay.
- Projects page: the overlapping fan is now tiled rows (`design/fan/CardFan.tsx`; supersedes the fan of `2026-11-28-project-posters` §4). Same card size as before (180–260 px wide, 1.45 tall), a gap of 0.16 card widths between them so none overlaps, up to six to a row (then a new row), level with the middle of the page. Each rests straight; hover or keyboard focus lifts and grows one card into the gap and slides its details sheet up. Narrow pages keep the scrolling strip.
  - `pieces.css`: project cards are rounded (16px) instead of cut-cornered; the hover glow round the open card is gone; fan rules now key on `data-layout="tiles"`.
  - `CardFan.test.tsx` is rewritten for the tiled layout (the fan's hit areas, overlap and reach no longer exist).
- The carousel idea (`dev-plans/2026-12-15-project-carousel/plan.md`) is not going ahead; the cards just rest straight now (no tilt or drop), so `poseFor` no longer takes a place.
- `pieces.css`: the project card pictures are at 10% opacity (`[data-ui="project-art"]`); the words and the card are not.
- `pieces.css`: the project cards have no fill (`project-card-in` is transparent, and the fades behind the top and foot words are gone), so the wallpaper shows through.
- Project pictures (local data under `.devdeck/data/workspaces/*/poster.svg`, not in git): the background gradient is removed from all five, so only the logo shows (acme: the four layers and the diamond; projects: the sunset, cut at the horizon; the others keep their scene). Originals are copied to the session scratchpad.
- `pieces.css`: the project cards have the Overview's soft black shadow (Effects Full).
- `pieces.css`: a card with no picture has no dot grid behind its initials; it is just the transparent card.
- `pieces.css`: the sidebar's current-page highlight (`nav-pill`) uses the Overview glass (black gradient, blur 14px + saturate, black shadow with Effects Full) instead of the grey tint.
