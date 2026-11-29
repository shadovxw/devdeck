# Changes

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
