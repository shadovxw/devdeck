# devdeck: project rules

Personal developer cockpit on top of VS Code. Go backend + React SPA, local only for v1.
The plan is in [`dev-plans/00-implementation-plan.md`](dev-plans/00-implementation-plan.md); read the section for the phase you are working on before changing code.

## Stack and layout

- Go 1.26 (module `github.com/shadovxw/devdeck`, `go.mod` at the repo root), Echo v4, zerolog.
- `web/` is React 19 + Vite + TypeScript. **Use `npm`, not pnpm or yarn**: CI runs `npm ci` against `web/package-lock.json`.
- Layout follows plan §3: `cmd/devdeck`, `internal/*`, `sdk/`, `plugins/<name>/`, `web/`.
- Tool versions are pinned in `mise.toml` (Node matches CI). Tasks: `mise run dev | build | test | lint`.

## Git

- Never run `git init`, `commit`, `branch`, `checkout -b`, `fetch`, `pull`, `push` or `merge`. Give the user the commands instead. Read-only `status`, `log`, `diff` are fine.
- Default branch is `main`; work lands through PRs into `dev`. Branch rulesets require the "CI passed", "Security passed" and "CodeQL passed" checks.
- Commit messages end with the `Co-Authored-By` line given in the session's attribution reminder.
- Do not edit `ui-mockup/nav.js` or `ui-mockup/plugins.html` until the plan/notification work has merged.

## Security

- Listen on `127.0.0.1` only and keep the Host/Origin check on HTTP and WebSocket (plan §6.1). Auth is deferred; do not add it unasked.
- Secret values stay masked in the UI, are never logged, and are never sent to Claude or MCP (names only). Secrets live in the OS keyring, never in YAML or SQLite.
- Write actions (SQL, migrations, clean-ups, pushes) are local-only and need a confirmation step.
- CI scans every commit with gitleaks, semgrep, trivy and CodeQL. Do not commit key-shaped sample strings, `Math.random()` for ids, or CDN `<script>` tags without `integrity`. A real secret is rotated, not added to `.gitleaksignore`.

## Keep the product generic

- This repo is public. New code, docs, tests, fixtures and sample data must not mention the owner's employer, the internal product devdeck is first used on, or anything specific to it: service, database and ticket-system names, the GitHub org, Docker Hub namespace, domains, hostnames, IPs or emails. Use neutral demo names (`acme`, `demo-api`, `example.com`).
- Real workspace config (repos, stacks, connections for the owner's own systems) belongs in a separate private repo, never here. Plan §13 question 2.
- Some older files under `dev-plans/`, `ui-mockup/` and `ui-design/` predate this rule. Do not copy their specifics into code; the mockups are deleted once the product is nearly done.

## UI

- One style, **Neon** (plan `dev-plans/2026-11-21-portfolio-look` §8d), being moved to the minimal cyberpunk look step by step (`dev-plans/2026-11-29-cyber-ui`, which wins where they differ): Inter + JetBrains Mono, heavy titles, upper-case mono labels, a faint dot grid. Marks are small round dots, never diamonds. No borders and square corners (cut corners instead of rounded ones), no icon-background chrome; one accent; glow is the only shadow, and only with Effects on.
- The style lives in `web/src/design/looks.css` and `pieces.css`, built from theme tokens; components keep their plain base classes and expose `data-ui` hooks for it.
- Minimal text; explanations go in tooltips. **Cyber** (dark, electric blue) is the one built-in theme and the default; people can make their own (`web/src/theme/`, `docs/appearance.md`), light ones too, so shared parts must not assume a dark page.
- The launch intro, the Home orb, the mini-orbs and the D logo (`web/src/design/mark.ts`, on Home and the sidebar) are frozen: they keep their shapes and colours (the `--orb-*`, `--mark-*` and `--brand*` tokens, the last two mixed from the orb's). Don't edit `web/src/design/intro/` or the logo unless asked (`dev-plans/2026-12-10-splash-intro`).
- Buttons are `<Button>` or a class from `buttonVariants`, and short either-or choices are `Segmented` (look in `design/buttons.css`). One primary a view at most; never give a button its own height, text size or red fill.
- Surfaces are the four steps `bg-surface-0` (page and chrome), `-1` (sunken), `-2` (panels, the default), `-3` (raised); never a raw hex or `bg-fill` for a card. Spacing is `--sp-1` to `--sp-8` (panel padding `--sp-5`, gap between panels `--sp-4`). Upper-case mono labels use `--track-label`, never a hand-typed tracking. `--line` and `--line-strong` are for rules inside tables and lists only, never a card edge.
- Text sizes come from the scale (`text-label`, `text-sm`, `text-base`, `text-title`, `text-metric`), never `text-[13px]`.
- The full orb is Home's only; other empty pages get the mini-orb pattern (§8d).
- Colours, type and motion come from tokens (`dev-plans/02-frontend-design-system.md`). Never hard-code a colour in a component: use the tokens, so every theme reaches every screen. The design samples in `ui-design/` are the reference.

## Working rules

- Every work item keeps `dev-plans/<date>-<name>/changes.md` current while coding (what changed and why), next to its `plan.md`.
- Each phase ends with a short `dev-plans/NN-<phase>.md` describing what was built.
- Keep the plan honest: if a decision changes, update the plan in the same PR.
- Tests: table tests for Go units; Vitest for web hooks and stores; no real tokens or secrets in fixtures.
