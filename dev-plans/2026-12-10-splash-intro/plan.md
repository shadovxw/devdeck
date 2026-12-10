# Splash intro: new particle build, original logo

## Goal

Keep the new splash (a band of particles sweeps together into the D) but build the **original D**
(stem, folded ribbon, `>_`) with the polish it has on `dev`: a 3D bevelled mark, lights and a light
sweep. Show that logo at the top left instead of `dd.`, on Home and in the sidebar.

The flat blue/purple D goes away. Added later by the owner: `brand/`, the favicon and the app icon
in the same shades, and the missing taskbar and Alt+Tab icon (see `changes.md`).

## Stays as it is

The particle band, the sweep into the D, all timings in `timeline.ts` (`BUILD`, `D`, `AT`, `HOME`),
the wordmark lockup, the stream into the orb and the move into Home.

## Steps

### 1. Logo and colours: the original D in the orb's shades

Changed while building: the owner asked for the orb's blue and red shades instead of teal.

- `web/src/design/mark.ts`: the D's paths, gradients and shades, shared by `Logo.tsx` and the intro;
  the boot `<svg>` in `web/index.html` is a copy.
- `web/src/design/tokens.css` and `web/src/theme/builtins.ts`: `--mark-*` and `--brand*` come from
  `--orb-primary` and `--orb-critical`.

Check: boot splash, sidebar, error page and offline screen show the original logo.

### 2. Intro: particles build the original 3D D

`web/src/design/intro/`:

- `scene.ts`
  - Bring back from `dev`: the extruded stem, ribbon, chevron and cursor, their materials and the
    lights (key, rim, sweep).
  - Remove the flat plane, `paintMark` and the canvas texture.
  - `sampleMark` samples the logo as `Logo.tsx` draws it, and the same gradients are projected onto
    the 3D shapes, so nothing changes colour when the mesh appears. Tune `step` to keep the
    particle count near today's (the original D covers more area).
  - Particles land on the mark's front face (z = `46 * S`), so the mesh does not hide them. The
    build shader sets z to 0 today, so it needs a uniform for this.
  - The mesh fades in with `fill`, the `>_` pops with `prompt`, the cursor blinks with `cursor`.
  - The D stays face-on, without `dev`'s tilt: the band is laid out flat across the window and is a
    child of the same group, so a tilt would skew it. Depth shows through the bevel, lights and sweep.
  - The stem fly-in and ribbon swing do not come back: the particles do the assembling.
- `timeline.ts`: add back only the `sweep` field, at `dev`'s moment plus `BUILD` (3.2 s to 3.8 s),
  with its test.
- `Intro.tsx`: `markColors()` takes the shades from the orb's colours.
- Update `timeline.test.ts` and `intro.test.tsx` to match.

### 3. Home: logo instead of `dd.`

- `web/src/pages/home/Launcher.tsx`: `<Logo>` inside `[data-ui="launcher-mark"]` replaces
  `dd<span>.</span>`; keep the `aria-label`.
- `web/src/design/pieces.css`: the `launcher-mark` rule sets a size (about 40px) instead of fonts.
- The logo uses its own shades here (no accent recolour), so the intro's D lands on an
  identical logo. `Intro.tsx` already aims at `launcher-mark`.

### 4. Docs

- Rewrite `changes.md`.
- `CLAUDE.md`: the line calling the intro, the sidebar logo and `dd.` frozen is updated, since the
  owner asked for this change.

### 5. Sidebar: logo instead of `dd.` on the other pages

- `web/src/app/AppSidebar.tsx`: remove the `wordmark-neon` span; the logo stays, a little larger
  when the sidebar is open (about 32px).
- `web/src/design/looks.css`: remove the rule that hides `[data-ui="logo"]` in the open sidebar, and
  the accent recolour of that logo, so it looks as it does everywhere else. The `wordmark-neon` styles
  stay: the offline screen uses them for its "devdeck" text.
- `Intro.tsx`: `measure()` drops its `wordmark-neon` fallback, so on other pages the intro's D lands
  on the sidebar logo.

## Done when

- `npm test` and `npm run build` pass in `web/`.
- Browser check of a cold start on Home and on another page: the band builds the 3D D, the
  prompt and cursor show, the sweep crosses it, and it lands on the new Home logo with no colour
  jump.
- No `dd.` is left on Home or in the sidebar, open or folded.
- Reduce motion shows the short fade with the original logo.
