# Changes

## 2026-11-29: step 2, focus, selection, scrollbars, atmosphere
- Focus is a 1px ring with a 4px halo on every control, at every Effects setting (`design/looks.css`, outside any layer so a control's `outline-none` can't remove it). It replaces the glow-only focus. Home's menu rows keep their inside ring; project cards get one inside their edge, because their cut corners clipped the ring away (they showed none before either).
- Selection is the accent at 35% under `--ink` text. Scrollbars are thin and accent-coloured on every element, from the base layer so the sidebar can still hide its own.
- Atmosphere at Effects Full: `--scanline` and `--vignette`, kept with `--signal` in `theme/derive.ts` (`SCHEME_TOKENS`) and transparent on a light page. The vignette is under the page (plan decision 6); the shell's main column lost its own background so it shows. Scanlines are at `z-index: 40`, take no clicks and are off on Home.
- Below Effects Full, `--neon-glow` and `--shadow-float` are empty: floating layers stand off the page by their glass and colour. Before, the button hover glow and the menu glow ignored the setting.
- Two fields are exempt from the focus ring, since a click counts as focus-visible in a text field: the YAML editor (cursor and active line mark it; the ring was half clipped) and Home's search (its bar has a line under it).
- With Full, the desktop sidebar has no background of its own, or it showed as an edge beside the vignetted page. The Hosts page's example block does the same until step 4 gives code blocks their own fill.
- The scanlines do lie over the mini-orbs and the sidebar logo (they are kept off Home and the intro only): 1.8% white on one pixel row in three, not told apart by eye in screenshots; no pixel diff was made. For the owner to decide.
- No 48px line grid (plan decision 6); the dot grid is as it was until the world layer (2a).
- Tests: muted text stays 4.5:1 under a scanline; a light page has neither layer.
- **Flaky, not fixed:** `docs-page.test.tsx` "lists the guides and shows the first one" failed in two of the first three full runs here (about 6s, against 2s when it passes), then passed in the later ones; one further run hung and was stopped. Most likely the lazily loaded Markdown chunk missing the 5s `findBy` wait on a busy machine; the error text was not captured. CSS is not loaded in tests, so the styles can't be the cause.
- Checked in the browser: both layers' stacking and that neither takes clicks; the layers and glow off at Reduced and Off with the dot grid left; an imported light theme has neither; Home has no scanlines; keyboard focus on a sidebar control, a Home menu row and a project card; a mouse click in the YAML editor and Home's search draws no ring; 8 routes at 900px wide have no sideways scrolling; no console errors.

## 2026-11-29: step 1, tokens and Cyber
- `theme/builtins.ts`: Cyber added and made the default. Paper and Paper Dark are bases only, and gained the tokens they used to take from `tokens.css` (brand and logo-mark colours), so a light theme keeps its dark mark now that `tokens.css` is dark. A test keeps every base setting the same token names.
- `theme/store.ts`: mode starts at Dark with Cyber in both slots; a stored Paper choice falls back to Cyber; switching themes clears every base's tokens.
- `internal/api/themes.go`: `cyber` is the only built-in to choose; `cyber`, `paper` and `paper-dark` are accepted bases and reserved ids.
- `design/tokens.css` is Cyber, so the page is dark before any script runs; `index.html` follows.
- `design/looks.css`: fills are ink at 5%, accent at 12% and 18% (these override the theme's own, as before); the empty-page art draws with the orb's colours.
- Frozen colours: `--orb-*` tokens, read by `design/orb/model.ts` and given to the intro, the logo and "dd." in `looks.css`.
- `--signal` (live data), `--cut`, `--cut-sm`, `--tick`, `--rule`. A theme made light gets a deeper `--signal`.
- Type scale in `design/theme.css`; every arbitrary text size in `src` moved onto it (13px muted lines → 12px, other 13px → 14px). `lib/utils.ts` tells `tailwind-merge` the new size names; shadcn parts use `text-base` to stay 14px.
- A theme saved with the id `cyber` (possible before it was the built-in's) loads as `cyber-custom`.
- Still on pixel sizes: about 60 `font-size` rules in `pieces.css` and `looks.css`; step 4 moves the parts it restyles onto the scale.
- A contrast check for muted text on panels (Cyber: 4.85:1; on the page: 5.13:1).
- Checked in the browser (throwaway server, a copy of the demo data): two themes saved on `paper-dark` still load and the chosen one stayed chosen; choosing Cyber is saved by the server; the intro's frame at 2s matches the one taken before, and its wordmark, glow, backdrop and skip colours have the old values; the Home orb, a mini-orb and the folded logo look as before; 11 routes at 900px wide have no sideways scrolling and logged no new errors.
