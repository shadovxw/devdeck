# Changes

## 2026-11-29: step 2a, motion foundation and the world layer
- `lib/motion.ts`: the spec's springs, the gaps between things arriving in turn (`gap`; `stagger` is taken) and `motionLevel`. `lib/use-motion-level.ts` follows Effects, Reduce motion and the system setting as they change. New code uses it; the orbs, the intro and the dot lens keep their own checks.
- `design/world/`: `World` (mounted once in the shell) and, loaded only when it shows, `WorldStage` and `scene.ts`. A 24px dot grid (CSS, moved by transform), up to 900 particles in depth in the theme's accent (shader and seeded random copied from the intro), and a soft light that drifts to the focused panel. The camera moves per sidebar group and steps in per level; the pointer shifts the grid and particles by at most 8px; work makes it livelier; a failed write, or one more failing service, tints it red once.
- Full moves; Reduced is one still frame with no light; Effects Off or reduced motion mount nothing, and the page keeps its own grid. It does not load while the intro plays (`introPlaying` in `store/ui.ts`, set by `app/Boot.tsx`), draws nothing on Home, and stops on Home and while the window is hidden or not in use.
- Particles: pixel ratio at most 1.5; a quarter fewer when frames average over 24ms apart, down to 200. The line is above the spec's 16ms because the loop's 60-a-second cap gives gaps of up to about 21ms on a fast screen.
- Page changes: the layer has its own `view-transition-name`, with no old still and no fade.
- While the layer is there, off Home only (a flag, `data-world`, scoped away from `data-home-bare`): the page's own grid gives way to the layer's, and a 12px soft edge hangs below the top bar, or the light started at a hard line. The bar itself stays solid, so scrolled content doesn't show through it.
- The shader is compiled by one drawing while idle, so it isn't compiled inside the first change away from Home (that change: one long task of 51ms, development build, one run).
- 28 round trips between Home and Remote hosts (each builds an orb) did not cost the layer its WebGL context, so there is no context-loss handling. Not checked in the desktop window.
- No mutation runs by itself, so the red tint only follows something a person did or a service failing.
- Tests: the maths, the level, the signals, and `WorldStage` with a stand-in scene. The last one caught the still frame being drawn twice.
- Not counted as work: Doctor's "Check again" away from Health (the sidebar's dot reads Doctor on a timer); on Health, any Doctor read counts, that timer's too.
- WebGL contexts: one more than before (2 on a page with a mini-orb).
- Browser (a hidden pane, 30 frames a second, so frame rate was not judged): not mounted during the intro; Home matches the before shot by eye; one canvas through eight page changes, an unknown address included; the levels, parallax, pause on blur and resume; light-theme look; brighter while a faked write was pending and one red tint when it failed (the faked reply was on a plugin check; no real git fetch was run). First pass showed about 200 lit pixels: the particles were spread far past the camera's view and the 30fps pane had cut them to the minimum; the spread was tightened and the points made larger.
- **Performance not met or proven.** On the development build, 12 page changes gave 9 long tasks with the layer (worst 206ms) and 8 without it (worst 187ms): the pages' own loading, over the spec's 50ms either way. One run each. A `:root:has()` rule of this step's own was replaced by a flag on `<html>`. Frame rate on real hardware needs a Performance recording on a production build.
- **The two flaky tests are fixed** (the Docs one from step 2, and `overview.test.tsx` "shows CPU, memory and each disk", which here failed in 3 of 4 full runs): the first load of a page's lazy part had to fit in the 5s a test waits. Both files now load it before their tests, and those two take about 1.2s instead of 6s or more.
- `world-stage.test.tsx` stamps animation frames with the same clock as `performance.now()`: in a full run jsdom's own stamps made the frame loop draw nothing, and three tests failed every time.
- Of the full runs after these fixes, all but one passed. That one took 111s against a usual 48 to 77s, and a WorldStage test and two Logs tab tests timed out together in it; it did not happen again.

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
