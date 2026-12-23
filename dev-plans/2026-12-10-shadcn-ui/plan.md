# Move every UI part onto shadcn (components/ui)

Goal: every component a page uses is a shadcn component in `web/src/components/ui/`, added with
the CLI (`npx shadcn@latest add <name>`), so each one is styled and fixed in one place. Pages
import from `@/components/ui/...`, never from `design/` or a raw HTML tag.

Done on one branch, one component at a time. The tracker (`web/src/tracker`) is left out.

## How one swap goes

1. Re-skin the shadcn component to the Neon look (`design/looks.css`, `pieces.css`, `buttons.css`;
   tokens only, no border or shadow, cut corners). Keep the `data-ui` hooks the CSS finds.
2. Switch every page that uses the old part to the shadcn one.
3. Update the tests (roles can change) and delete the old `design/` file.
4. `npx tsc -b` and `npx vitest run` before moving on.

## Done

- [x] Add all shadcn components (`calendar` left out: it needs react-day-picker 9+, the tracker needs 7)
- [x] `Panel` → `card`
- [x] `Segmented` → `toggle-group` (items are now `radio` in a `radiogroup`)
- [x] `Tabs`, `FamilyTabs` → `tabs`
- [x] `Menu` → `dropdown-menu` (as `MoreMenu`, `components/ui/more-menu.tsx`)
- [x] `Tag`, `StatusPill` → `badge` (`Badge tone`, and `StatusBadge` in `components/ui/status-badge.tsx`)

## To do

- [x] `empty` re-skinned; `QuietEmpty` and `NoResults` → `empty` (`components/ui/quiet-empty.tsx`, `no-results.tsx`)
- [x] `EmptyState` (the orb one) → `empty` (`components/ui/empty-state.tsx`; the mini orb and `EmptyArt` stay as they are)
- [x] `ErrorView` → `alert` (`components/ui/error-view.tsx`, on `Alert`)
- [x] `DataTable` → `table` (PR 1: `components/ui/table.tsx` carries the look, `RowActions` moved with it; Plugins and Repos)
- [x] Raw `<table>` → `table`, PR 2: remote hosts (`HostsPage`, `HostVersions`)
- [x] Raw `<table>` → `table`, PR 3: project, docs and overview pages (`StackCard`, `images/History`,
      `OverviewPage`, `docs/Markdown`, `ClaudePage`)
- [x] Raw `<table>` → `table`, PR 4: Features (`Overview`, `Reviews`) on a `spaced` variant of `Table`
- [ ] Raw `<table>` → `table`, last: the GitHub and Docker Hub tables, with the Connections redesign below
      (it rebuilds those pages). `HostActions.tsx` has its own `RowActions`; alias one.
- [x] Raw `<select>` → `NativeSelect`, PR 1 (not the Radix `Select`: it renders its own popup, and the tests and
      phones drive the real `<select>`). `NativeSelect` re-skinned. GitHub and Docker Hub wait for the redesign.
- [x] Raw `<input>` → `Input`, PR 2: logs, images, project (`QueryBar`, `SaveFilterForm`, `MutedNoise`, `ImagesPage`,
      `ImageRowView`, `PosterSetting`, `StackLogs`) and `StackEditor`'s `<textarea>` → `Textarea`, re-skinned. The
      hidden file picker in `StackEditor` stays a raw `<input type="file">` (it is `sr-only`, a button opens it).
- [x] Raw `<input>` → `Input`, PR 3: forms and settings (`FormView`, `NewProject`, `EditorBar`, `Launcher`,
      `HostsPage` token box, `HostVersions`). `ThemeGallery`'s `sr-only` file picker stays raw. Left: the GitHub
      and Docker Hub inputs, with the Connections redesign.
- [x] Raw checkbox → `Checkbox`, PR 4 (`LogList` ×3, `MutedNoise`, `ServiceFacet`, `ImageRowView`, `ImagesPage`,
      `FormView`, `NewProject`); tests moved from `.checked` to `aria-checked`
- [ ] `pillInput`/`pillSelect` in `design/pills.ts` go once the GitHub and Docker Hub pages are rebuilt
- [x] Raw `<button>` → `Button` (about 60 files; the biggest step), in six PRs. GitHub and Docker Hub pages stay raw
      until the Connections redesign (they and `design/Splash.tsx`, which is frozen, are the only raw buttons left).
      The `pill*`, `quietButton` and `primaryButton` names stay for links and those two pages; delete them with the redesign.
  - [x] PR 1: `Button` gets a `plain` variant and a `type="button"` default, with tests
  - [x] PR 2: shell and shared parts (`WindowControls`, `AppSidebar`, `sidebar`, `CheckRow`)
  - [x] PR 3: Home, Logs, Images and `StackLogs` (about 55 buttons)
  - [x] PR 4: Project, Features and `StackEditor` (about 40)
  - [x] PR 5: Hosts, Claude, Repos, Plugins, Doctor, Appearance (about 40)
  - [x] PR 6: Workspaces and the workspace editor (28)
- [x] Move the custom parts with no shadcn version into `components/ui/`: `PageHeader`,
      `SectionLabel`, `StatusDot` and the other marks, `CodeBlock`, `Sparkline`, `CheckRow`,
      `IssueList`
- [ ] Rebuild the page-specific cards (`StackCard`, `HostCard`, `ConvertCard`, `WorkspaceCards`) on `card`
- [ ] Delete what is left in `design/` and update `CLAUDE.md` (UI section) and the design docs

## Connections pages: redesign from the design canvas

The GitHub page's sheets and confirm popups are planned in `dev-plans/2026-12-23-connections-sheets/plan.md`.
The GitHub page’s tables, inputs, select and buttons have moved to shadcn; only Docker Hub is left.

A Claude design canvas, "devdeck GitHub connections redesign", has two boards: GitHub and Docker Hub
(each shown with its side sheet open). Build it on the shadcn parts above, after `table`,
`Input`, `Select` and `Button` have moved (it needs all of them). Use the theme tokens and the Neon
look; **do not copy the canvas's hex colours or its Geist font** (the project uses Inter and
JetBrains Mono, tokens only). Its sample names, emails and orgs are real, so use `acme` and
`example.com` in tests, fixtures and docs.

Both pages share one layout:

- Breadcrumb `System / Connections / <page>`, then the title and one line of status
  (a dot and text, such as "1 account ready", plus counts) with **one primary button** on the right.
- Tables with upper-case mono column labels, no card edges, a quiet hover row, and a **"more
  actions" menu** on each row (`dropdown-menu`; the last item, "Remove…", is the destructive one).
- Adding or editing happens in a **right-hand `sheet`**, not an inline form: labelled fields
  (`Input`, `Select`), a hint under a field when needed, **Cancel** and one primary at the bottom.

GitHub page:

- Header: "gh signed in · N accounts", profile and rule counts; primary **New profile**.
- **Accounts**: cards in two columns (account name, "gh default" and the scopes). Read only.
- **Profiles** table: Profile, Account, Commits as, Status. Row menu: Edit, Check access, Remove….
- **Routing rules** table: pattern → profile, row menu; **Test URL** input beside the title;
  "+ Add rule" as a quiet button under the table.
- A status line for the git credential helper, with a Details link.
- New profile sheet: Name, GitHub account (select), Commit name, Commit email, a hint to run
  `gh auth login` for another account; Cancel, Save profile.

Docker Hub page:

- Header: "N account ready" and a build secrets count; primary **Add account**.
- **Accounts** table: Name, Username, Pushes to, Token (dot and "In keychain"). Row menu: Edit,
  Test login, Replace token, Forget token, Remove….
- **Build secrets**: **Add secret** as a secondary button, and an `empty` state that says what they
  are (`RUN --mount=type=secret`, kept in the keychain).
- Add account sheet: Name, Username, Organisations (optional), Access token (masked, with the hint
  on where to make one), Cancel, Test and save.

Notes for the build:

- Secret values stay masked and never go to Claude or MCP (CLAUDE.md, Security).
- The row menus use `MoreMenu`, which already takes a destructive item.
- This is more than one PR: GitHub page first, Docker Hub second, and the shared header, table row and
  sheet-form pieces before both.

## Stays as it is

The frozen brand parts: `Logo`, `Splash`, `BootSequence`, the orbs, `Intro`, `CardFan`
(`design/intro/`, the logo; see CLAUDE.md).

## Open notes

- `design/world/` (the 3D dot layer) is no longer mounted by any page; delete it or keep it.
- A fine-line texture remains on the project graph nodes (`pieces.css`), and the `--scanline`
  token is still in the theme code; remove them if the lines are not wanted there.
- Pages show no dots except Home (Home draws its own, `design/DotLens.tsx`).
- About 58 places draw their own `role="alert"` message (a `<p>` or `<div>`). They could use `Alert` too; that is
  a separate sweep, best done with the raw-`<button>` and `<input>` passes since the same files change.
- An `Alert` shrinks any `svg` that is its direct child to 16px; wrap art or a logo in a `div` (see `error-view.tsx`).
