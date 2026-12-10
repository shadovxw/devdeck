# Splash intro: particle build, original logo (changes)

The owner picked a splash where a band of particles sweeps together into the D (variant B of the
preview), kept their original D (stem, folded ribbon, `>_`) rather than the preview's flat one, and
asked for the orb's blue-to-red shades and for the logo in place of `dd.`.

## What changed

- `web/src/design/mark.ts` (new): the D's paths, gradients and shades, shared by `Logo.tsx` and the
  intro. `index.html` keeps a copy for the boot splash.
- Colours: the logo reads `--mark-stem/from/mid/to/deep`, mixed from `--orb-primary` and
  `--orb-critical`; the prompt is a light tint of the primary (dark on Paper) and the cursor the
  critical red. `--brand*` (wordmark, boot bar) follow the orb too. A theme that changes the orb
  changes the logo.
- Intro: particles sample the logo and land on its 3D form (the extruded, bevelled mark with the
  rim light and light sweep from before), with the gradients projected onto it. New frame fields
  `band`, `build`, `fill`, `prompt`, `cursor`; everything after the D is formed runs `BUILD` (1.0s)
  later. The stem fly-in, ribbon swing and tilt are gone: the particles do the assembling.
- Home (`Launcher.tsx`) and the sidebar show the logo instead of `dd.`. The sidebar's accent
  recolour of the logo is removed.

## Icons and brand files

The owner then asked for these too: `brand/` (SVGs, PNGs, sheet), the favicon, `build/appicon.*` and
`build/windows/icon.ico` are in the orb's shades.

## No logo on the taskbar preview or Alt+Tab (fixed)

`cmd/devdeck/rsrc_windows_amd64.syso` held the icon as resource 2, but Wails loads the window's icon
as resource 3 (and the large one as 32512), so the window had none. `scripts/make-syso.mjs` now builds the file with the right
numbers (`make-icons.mjs` runs it), and `cmd/devdeck/icon_test.go` checks them.
