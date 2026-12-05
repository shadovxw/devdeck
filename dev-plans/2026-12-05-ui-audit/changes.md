# Changes

## 2026-12-05: stage 1, tokens
- `design/tokens.css`: surface ladder `--surface-0` to `-3` (page, sunken, panel, raised), all derived from `--bg`, `--inset`, `--surface-float` and `--ink`. `--surface-1` used to be the card colour; every `bg-surface-1` in `src` is now `bg-surface-2`, and the top bar uses `bg-surface-0`.
- `--line` (ink 6%), `--line-strong` (ink 12%) and `--line-accent` now have values; they were transparent, so every `border-line` rule and the repo search outline drew nothing. `--rule` is an alias of `--line`. Still no card borders.
- `--sp-1` to `--sp-8` and `--track-label` (0.14em). The upper-case mono labels in `pieces.css`, `looks.css`, the sidebar groups and the dock tooltip use it instead of their own 0.06 to 0.18em. Splash, intro and kicker flourishes (0.2em and up) and button/tag tracking are left as they were.
- `theme/builtins.ts` and `theme/derive.ts` no longer set `--surface-1`/`-2`/`--surface-inset`: the ladder is CSS only, so every theme follows it.
- Geist and Geist Mono are removed (imports, `package.json`, lockfile, token fallbacks, one `pieces.css` rule). Text is Inter, labels JetBrains Mono, as `looks.css` already set.
- `internal/usage`: Docker's negative reclaimable size (`-6.012e+09B (-36%)`) shows as a dash; table test added.
- Not changed: type scale (cyber-ui already has label/sm/base/title), radii, any page layout.

## 2026-12-05: stage 2, SectionLabel and Hosts as the reference page
- Already there from cyber-ui, so not rebuilt: `Panel`, `StatusDot`, `Tabs`, `EmptyState` and the four button looks (primary, secondary = the audit's "default", ghost, ghost + `btn-danger` = "danger").
- New `design/SectionLabel.tsx`: `<SectionLabel as="div|span|h2|h3|h4|label">` and `columnHead`, the class of a table's column head. One look, shared with a Panel's heading in `pieces.css`, on `--track-label`.
- `Panel` padding is now `--sp-5` (24px, was 16px). Only Overview uses a Panel today.
- Hosts (`pages/HostsPage.tsx`): each host is a `Panel` (it was the page colour, so there was no panel); the host's state is a `StatusDot` and a mono word; Connect, Try again, Disconnect and Sign in to AWS are the plain secondary button (Save token stays the one primary); Replace and Forget token sit under an "Agent token" `SectionLabel` as small buttons, Forget in the danger style; the stack well is `bg-surface-1`; the version line and the "read-only" tag are mono; both tables use `columnHead` with a `--line-strong` rule under it. `HostVersions.tsx` tables too. Container states keep their own shapes (triangle, square, ring), which carry meaning beyond colour.
- Not done here: Doctor, Connections, Plugins (later stages), `bg-fill` deploy note on Hosts.
- Tests: `design/section-label.test.tsx`; Hosts tests unchanged and green.

## 2026-12-05: stage 3, route transitions
- Checked the audit's steps 1 to 3 against `design/motion.css` and the links: nearly all of it was built by cyber-ui. Already in place: `viewTransition` on the sidebar, Home's menu and tabs; `view-transition-name: page` on the page area only (sidebar and top bar stay put); a `page-title` name so the title is in place first; Effects Full / Reduced / Off and the reduced-motion setting all gate it (Reduced is a fade and a 6px rise; Off, reduced motion and keyboard actions are cuts); Home has its own scene change.
- What was missing: eleven page-to-page links and one `navigate()` had no `viewTransition` (the breadcrumb parent, Connections cards, Features cards, Images and Repos links, project and repo links, the update notice's View action). They have it now. Links inside the Docs guides stay plain: they change content inside one page.
- Left as cyber-ui has it, on purpose: the leave and arrive times (Reduced 100ms out and 180ms in, Full 220ms out and 320ms in after 60ms), and a title that fades in place, not one that morphs. The audit's flat 180ms and group morph would change what was already chosen and checked there; say so if you want them.
- Checked in the browser: a Connections card link starts a view transition at Effects Full.
- Stage 6 keeps the stagger and the project-card morph.

## 2026-12-05: stage 4, DataTable on Repos, Plugins and Health
- cyber-ui never committed a DataTable, so it is new: `design/DataTable.tsx` (`DataTable`, `RowActions`) and its rules in `pieces.css` (`data-ui="table"`). Head: mono upper-case label with a `--line-strong` rule under it. Rows: 48px at least, `--line` between, `--surface-3` on hover (100ms). `data-cell="name"` is the first cell (medium, full ink), `data-cell="meta"` a path, id or version (mono 12px, soft ink), `data-muted` a row that is not there. The outer cells have no outer padding, because a table sits in a Panel.
- `RowActions`: the buttons stay in the page and the tab order at 35% strength and come to full on row hover or focus (always full on a touch screen).
- `Panel` takes a `style`.
- Repos: the table is in a "Repositories" Panel; a repository that is not cloned is a muted row whose only action is Clone (it had no other buttons already).
- Plugins: a Panel with "Plugins · N" and Check all in its head, a subtitle, a DataTable; the slug beside a name is mono and soft.
- Health: a Panel ("Checks") with the toolbar, group names as `SectionLabel`s, rows lift on hover; a version or path in a check's detail is mono; a subtitle. It stays a list, not a table: each check can have fix lines under it.
- Tests: `design/data-table.test.tsx`; the page tests are unchanged and pass.
- Checked in the browser with made-up data (Repos, Plugins): the muted row, the quiet-then-full actions on focus, the table fitting a 1360px window. Health was not looked at, only tested.
- Not done: the audit's separate "No upstream/Not cloned" groups on Overview (stage 5).

## 2026-12-05: stage 5, Overview as a "needs attention" board
- Order now: Needs attention; the running-stacks line (when some run); Active features and Branches; Stack and Docker; Machine. Subtitle added.
- `lib/attention.ts` does the counting (pure, table-tested): Problems (Health failures and warnings, from the same query as the sidebar's Health dot, so Overview does not run Doctor again), Behind, Uncommitted, No upstream, Not cloned. Only counters above zero show; each is a link to the page that deals with it. With none it is one mono line, "All clear · N repos · N hosts".
- A board is never called clear on a guess: while a source is loading it is a skeleton, and when one fails it says "Couldn't read health" (or repositories) instead. An answer of the wrong shape (an empty list where a report was due) reads as nothing.
- Active features: the features with steps left, as slim rows (title, steps done of total, a 2px bar in `--surface-3` and `--primary`, the repositories they touch). Branches: how many repositories sit on each branch, detached heads left out, six shown.
- Stack: stacks running, containers up, tunnels open (what exists, from data the page already had).
- Machine: one panel with three cells (CPU, Memory, Disk). `Trend` has a `compact` form (a sparkline, no grid or axes) and its fill is a little stronger (18%). The big figures and the facts text are as they were.
- Departures from the audit, on purpose:
  - **Hosts are not a counter.** A closed tunnel is a host's normal resting state (it opens when needed), so counting it as "down" would keep the board from ever being clear. Hosts show only as a count in the all-clear line, and open tunnels in Stack.
  - **Counters are plain links**, not filters: Repos and Hosts have no filter in their address.
  - **No Docker prune button.** It is a write action: it needs a server endpoint and a confirmation step, so it is its own change. The Can free column stays.
  - **No container states**: Docker's usage lists only running containers, so Stack shows counts, not states.
- Tests: `lib/attention.test.ts` (counting, clear, loading, failed, odd shapes, branch spread) and `pages/overview-board.test.tsx` (clear, attention, a failed source, features and branches). The existing Overview tests pass unchanged.
- Checked in the browser on a fresh dev server with made-up data: both the attention state and the all-clear line, and the board's layout at 1280px. The dev server already running on 5174 could not load the chart code after the dependency reinstall of stage 1 (Vite answered 504 for recharts); a restart of it fixes that.

## 2026-12-05: stage 6, character
- **Content settles in.** With Effects Full, anything marked `.enter` rises in on every page change, not only on first load (`design/motion.css`): the `--i` order the pages already set, 40ms apart, at most six steps (240ms) behind. The rows of a `DataTable` do the same, 28ms apart, the first six. Transform and opacity only. Reduced, Off and reduced motion have none of it.
- **Dot grid on every page:** already so. The world layer behind the app draws it on all of them; checked on eight pages in the browser. Nothing added.
- **Scramble-in title** (`design/scramble.ts`, `ScrambleTitle.tsx`, used by `PageHeader` only): the page title settles from machine glyphs into its words over 420ms, left to right. Our own small code, no library (React Bits was optional in the audit). The glyphs come from position and frame, not `Math.random`. The real words stay in the page and the heading's `aria-label`; the glyphs are laid over them, so nothing shifts. It does not play at Effects Reduced or Off, with reduced motion, or while a page name is flying in from Home (`data-launch`). This is the only use.
- **Project card becomes its page** (`lib/carry-card.ts`, called from `WorkspacesPage`): the card opened carries the view-transition name `project-card` for one second, and the project page's body (or its loading placeholder, since the project may still be loading when the change is captured) takes it, so the card grows into the page. Effects Full only; a keyboard open is a cut, as the other page changes are. The one shared-element change in the app. Cards have `data-key` for this.
- Tests: `design/scramble.test.ts`, `lib/carry-card.test.ts`.
- Checked in the browser (fresh dev server, made-up data): the title settling on a page change and the `.enter` animations running; the card's `group`, `old` and `new` pseudo-elements for `project-card` present after a card is opened; the dot grid on eight pages. Not measured: frame rate on real hardware, which this pane cannot say.
- The audit's whole list is now done except what is listed as left out in stages 3 and 5 (the audit's flat 180ms and title morph, Docker prune, counter filters).
