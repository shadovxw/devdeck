# Minimal cyberpunk UI and motion

> 2026-11-29 · owner: Vrishank Warrier · from the owner's design spec (private; not in this repo) · refines [`2026-11-21-portfolio-look/`](../2026-11-21-portfolio-look/plan.md) · status: **approved 2026-11-29; steps 1 to 4 built.**

## Goal

devdeck as one connected product: a minimal interface (one accent, no borders, cut corners, mono labels) with physical motion that carries the launch intro's world across every page.

## Frozen

The launch intro (nothing in `web/src/design/intro/` changes), the Home orb, the mini-orbs, the sidebar logo, the wordmark and the "dd." mark keep their shapes, motion and colours. Home's layout and content stay.

## Decisions

1. **One built-in theme, Cyber** (dark, `#3d8bff`), the default. Paper and Paper Dark are removed as themes at the owner's request. This replaces the portfolio-look plan's "no built-in theme" and "Paper is the default". It needs the one Go change: the server's list of built-in ids.
2. **`paper` and `paper-dark` stay as bases** nobody can pick, so themes saved or exported on them load unchanged. No migration.
3. **Frozen colours are pinned** with `--orb-*` tokens. `design/orb/model.ts` reads them first, and `looks.css` gives them to the intro, the logo and "dd.". On the older bases they follow the theme, so nothing changes there.
4. **The mini-orbs and the sidebar logo stay as they looked** (purple in the owner's theme), even though the spec also says purple appears only in the intro and Home's orb: "identical to before" wins.
5. **WebGL contexts:** the spec's "one in total" can't hold with the frozen orbs, which each make their own. The world layer adds one (plain `three`).
6. **One grid:** the world's dot grid; no 48px line grid on top. Scanlines and vignette stay, at Effects Full only. **The vignette lies under the page** (the spec draws it on top): drawn over the words, even 5% takes muted text on a panel below 4.5:1, and the spec's 45% leaves about 2:1 in the lower corners. The scanlines stay on top, below floating layers, and off on Home so the orb is untouched.
7. **Effects Off** keeps a static CSS dot grid and nothing else.
8. **"Soon" cards** dim the icon and title only, so body text stays readable, and carry a `SOON` tag.
9. **No registry installs** (`shadcn add`): the installed `radix-ui` and `motion` cover what is needed.
10. **"workspace" → "project"** in prose only. File names, commands, YAML keys and "VS Code workspace" are real names and stay.
11. **Mode (Light, Dark, System) stays**; it starts at Dark with Cyber in both slots.
12. **Type scale:** label 10.5, sm 12, base 14, title 28, metric 30.

## Steps

Each ends with lint, typecheck, Vitest and a browser check, then the owner commits.

1. Tokens, Cyber, Paper removed, type scale. **Done.**
2. Focus, selection, scrollbars, atmosphere. **Done.**
2a. Motion foundation: springs in `lib/motion.ts`, one motion-level helper, the world layer, performance check. **Built; frame rate on real hardware still to be measured.**
2b. Route transitions with View Transitions: orb flight, menu name to page title, mini-orb in the top bar. **Done.**
3. One Button and one segmented control. **Done.**
4. Panel, page header, tabs, status dot, empty state, code block. **Done.**
5. DataTable.
6. Pages: Repos, Plugins, Health, Connections, Settings, Docs, Overview, Hosts, Features, Projects, Home.
7. Sidebar markers.
7a. Panel assemble and micro-interactions.
8. Copy and names.
