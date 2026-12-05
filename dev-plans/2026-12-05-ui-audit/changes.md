# Changes

## 2026-12-05: stage 1, tokens
- `design/tokens.css`: surface ladder `--surface-0` to `-3` (page, sunken, panel, raised), all derived from `--bg`, `--inset`, `--surface-float` and `--ink`. `--surface-1` used to be the card colour; every `bg-surface-1` in `src` is now `bg-surface-2`, and the top bar uses `bg-surface-0`.
- `--line` (ink 6%), `--line-strong` (ink 12%) and `--line-accent` now have values; they were transparent, so every `border-line` rule and the repo search outline drew nothing. `--rule` is an alias of `--line`. Still no card borders.
- `--sp-1` to `--sp-8` and `--track-label` (0.14em). The upper-case mono labels in `pieces.css`, `looks.css`, the sidebar groups and the dock tooltip use it instead of their own 0.06 to 0.18em. Splash, intro and kicker flourishes (0.2em and up) and button/tag tracking are left as they were.
- `theme/builtins.ts` and `theme/derive.ts` no longer set `--surface-1`/`-2`/`--surface-inset`: the ladder is CSS only, so every theme follows it.
- Geist and Geist Mono are removed (imports, `package.json`, lockfile, token fallbacks, one `pieces.css` rule). Text is Inter, labels JetBrains Mono, as `looks.css` already set.
- `internal/usage`: Docker's negative reclaimable size (`-6.012e+09B (-36%)`) shows as a dash; table test added.
- Not changed: type scale (cyber-ui already has label/sm/base/title), radii, any page layout.
