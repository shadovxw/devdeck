# Changes: shadcn UI

- Added every shadcn component with the CLI. The 15 existing ui files were kept as they were.
  `react-day-picker` stays on v7 for the tracker, so `calendar.tsx` was removed.
- `Panel` → `Card` (`components/ui/card.tsx`, six pages). `design/Panel.tsx` deleted.
- `Segmented` → `ToggleGroup` (`components/ui/toggle-group.tsx`; Appearance, About, Images and
  Workspace edit). `design/Segmented.tsx` deleted. Items are `radio` in a `radiogroup`, so the
  tests look them up that way.
- Removed the full-page scanline overlay (`design/looks.css`).
- Removed the dot grid and particles from every page except Home: `World` is no longer mounted in
  `app/Shell.tsx` and the page's CSS dot grid is gone.
- `Tabs` → `Tabs`, `TabsList`, `TabsTrigger` (`components/ui/tabs.tsx`, Radix; Hosts, Logs and
  Feature pages). The accent line still slides (`SlidingMark`) and the look is the `data-ui="tab"`
  CSS in `looks.css`, now keyed on `data-state="active"`. Tabs open on mouse down and when focus
  moves, as Radix does. `design/Tabs.tsx` deleted; its test moved to `components/ui/tabs.test.tsx`.
- `FamilyTabs` is built on the same parts. Each tab is still a `NavLink` (`asChild`), so it keeps its
  `href` and the page changes on click or Enter; the roles are now `tab` in a `tablist`.
- Plan: added the Connections pages redesign (GitHub and Docker Hub boards of the design canvas) as a work item after the part swaps.
- `Menu` → `MoreMenu` (`components/ui/more-menu.tsx`) on the shadcn `dropdown-menu` (Logs page row
  menus and the toolbar's More actions). The menu is re-skinned to the Neon look (float surface, glow,
  no border, square corners). It opens in a portal on pointer down, so it is not cut off by a
  scrolling parent. Clicks and keys inside it stop at the menu so a table row does not react. New:
  a `destructive` item for "Remove…". Items are now `div role="menuitem"` with `aria-disabled`, not
  buttons. `design/Menu.tsx` deleted; its test moved to `components/ui/more-menu.test.tsx`. The test
  setup gained a `PointerEvent` stand-in for jsdom.
- `Tag` → `Badge` with a `tone` prop (`components/ui/badge.tsx`): the word in a thin box of its status
  colour, styled by `[data-slot="badge"][data-tone]` in `pieces.css`. Nothing but a test used `Tag`.
  `StatusPill` → `StatusBadge` (`components/ui/status-badge.tsx`, on `Badge`; Plugins page): same dot,
  word and one-time flash. `design/Tag.tsx` and `design/StatusPill.tsx` deleted; their tests moved to
  `badge.test.tsx` and `status-badge.test.tsx`.
- Fixed a test missed in the Tabs step: the family tabs are a `tablist` of `tab` links now (`pages.test.tsx`).
- `empty` (`components/ui/empty.tsx`) re-skinned to Neon: no dashed edge, no rounded corners, title and
  description in the theme's ink colours. `QuietEmpty` and `NoResults` (kinds 2 and 3) now sit on it
  (`components/ui/quiet-empty.tsx`, `no-results.tsx`; five pages and Logs). "Clear filter" is a
  `Button` link, so the `no-results-clear` CSS is gone. Tests in `components/ui/empty.test.tsx`.
  `EmptyState` (kind 1) stays in `design/EmptyState.tsx` until the next PR.
- `EmptyState` (kind 1, the mini orb) → `components/ui/empty-state.tsx` on `Empty`, `EmptyMedia`,
  `EmptyHeader`, `EmptyTitle`, `EmptyDescription` and `EmptyContent` (11 pages and `routes.tsx`). The
  mini orb and `EmptyArt` are untouched (frozen). It is still a labelled region with a level 2
  heading; the action is a `Button` (a link, or disabled with the phase in its tooltip until the page
  handles it). `design/EmptyState.tsx` deleted. Tests added to `components/ui/empty.test.tsx`.
- `alert` (`components/ui/alert.tsx`) re-skinned to Neon: no border, no rounded corners, theme tokens.
  `ErrorView` → `components/ui/error-view.tsx` on `Alert`, `AlertTitle` and `AlertDescription`; its
  buttons are `Button`s. Same screen as before: a level 1 heading when standalone, level 2 inside a
  page; the art and logo sit in a `div`, because an alert shrinks a direct `svg` child to 16px.
  `design/ErrorView.tsx` deleted; `ErrorPages` and its test import the new file; new
  `error-view.test.tsx`.
- `DataTable` → `Table` (`components/ui/table.tsx`). The shadcn `table` lost its stock borders, `text-sm`
  and padding: its parts carry no look, and `design/pieces.css` (`data-ui="table"`) draws the table as
  before. `Table` takes a required `aria-label` instead of `label`; `RowActions` moved into the same file.
  `PluginsPage` and `ReposPage` use `Table`, `TableHeader`, `TableRow`, `TableHead` and `TableCell`.
  `design/DataTable.tsx` deleted; its test moved to `components/ui/table.test.tsx`.
- Remote hosts tables (`HostsPage`: services and compose; `HostVersions`: history and image tags) →
  `Table` and its parts. They were styled by hand (`th`/`td` class constants, rules on every row);
  those are gone, so they now look like every other table: mono head, 48px rows, faint rules, hover.
  Cell content classes (mono, truncate, `text-end`) stay. The `th`/`td` constants and the
  `columnHead` imports were removed from both files. Rows are now centred, not top-aligned.
- Project, docs and overview tables → `Table` and its parts: the project's stack services (`StackCard`),
  the image build history, the Claude access calls, and the tables in the docs guides (`Markdown` maps
  `table`, `thead`, `tbody`, `tr`, `th` and `td` to the parts; cells keep `align-top`). Their hand-made
  `th`/`td` classes and row rules are gone. `StackCard`'s wrapper got `px-4` because the table now sits flush
  to its container, and its "Up for" and port cells stay on one line. `OverviewPage`'s own `Table` helper
  became `UsageTable`; it keeps its `usage-table` hook (the compact look, visually hidden for screen readers).
- Features grids (`features/Overview.tsx` per-repo layers, `features/Reviews.tsx`) → `Table` and its parts,
  on a new `variant="spaced"`: no `data-ui="table"` look, `border-separate` with 2px between rows, and the
  pages keep their own row tints, the selected-row highlight and cell classes. Each Overview grid is now named
  ("PRs of <repo> by layer"). The variant is covered in `table.test.tsx`.
- `NativeSelect` re-skinned to match `Input`: fill background, no border or radius, 34px (`size="sm"` 32px), one
  chevron in `--ink-3`, the global focus outline. `wrapperClassName` sets the width (the box around the select),
  `className` goes on the select. The 8 raw selects (`DoctorPage` ×2, `FormView`, `ProjectOverview`,
  `ProjectLogs`, `FilterBar`, `StackLogs`, `HostsPage`) use it and lose their own heights, rounded corners and
  focus rings; `FilterBar` keeps its calendar icon but no longer draws a second chevron. `native-select.test.tsx`
  is new. The GitHub and Docker Hub selects stay raw until the Connections redesign.
- `Textarea` re-skinned to match `Input` (fill background, no border or radius, global focus outline, `resize-y`);
  `textarea.test.tsx` is new. Text inputs → `Input` in `QueryBar` (inside its own fill bar, so transparent and
  unpadded), `MutedNoise`, `SaveFilterForm`, `ImagesPage` search, `ImageRowView` tag, `PosterSetting` and the
  `StackLogs` pattern box; `StackEditor`'s `<textarea>` → `Textarea`. They lose their own heights (30, 32, 36
  and 40px are all 34px now), `bg-inset`, rounded corners and focus rings; pages keep only width and the mono
  font. The hidden file picker in `StackEditor` stays raw (it is `sr-only`; a button opens it).
- Text inputs → `Input` in the workspace form (`FormView`: name, root, description, repo id, path and remote),
  `NewProject` (folder and name), the theme name in `EditorBar`, the Home `Launcher` search (transparent inside
  its own bar, like `QueryBar`), the remote host token box and `HostVersions`' new-tag field. Their `input` and
  `field` class constants, `pillInput`, heights (32, 34 and 40px are all 34px now), `bg-inset`/`bg-bg`, rounded
  corners and focus rings are gone; pages keep width and the mono font. `ThemeGallery`'s `sr-only` file picker
  and the checkboxes stay raw (checkboxes are the next PR). `pillInput` now only has the GitHub and Docker Hub
  pages as users.
- `Checkbox` re-skinned: a square 16px `--fill` box, no border, the accent and a tick once checked, the global
  focus outline. It is a Radix button with `role="checkbox"`, so `onCheckedChange` gets a boolean and tests read
  `aria-checked` (not `.checked`); a wrapping `<label>` or an `aria-label` names it. The 9 raw checkboxes
  (`LogList` Wrap, UTC and Collapse repeats, `MutedNoise`, `ServiceFacet`, `ImageRowView`, `ImagesPage` select-all,
  `FormView` local only, `NewProject` include) use it; the 12px logs boxes are 16px now (`ServiceFacet`'s first
  column grew from 14 to 16px) and the `new-repo` checkbox rule in `pieces.css` is gone. `checkbox.test.tsx` is new.

- `Button` gets `variant="plain"` (no button look: a clickable row or text link that sets its own classes; keeps the
  `data-slot` hooks) and defaults to `type="button"` (not on `asChild`, so links stay clean), so a button in a form never
  submits by accident; submit buttons say `type="submit"`. `button-component.test.tsx` is new. First PR of the raw
  `<button>` → `Button` move; the other five are listed in `plan.md`.

- Raw `<button>` → `Button`, PR 2 (shell): `WindowControls` (ghost icon buttons, 32px not 36; Close keeps its red hover),
  the `AppSidebar` collapsed-rail initial and the `SidebarRail` (both `variant="plain"`, they keep their own classes),
  and `CheckRow`'s copy button.

- Raw `<button>` → `Button`, PR 3 (Home, Logs, Images, `StackLogs`): 53 buttons in 18 files. The `pill`, `pillSmall`,
  `pillDanger`, `pillPrimary`, `small`, `primary` and `buttonVariants(...)` class names became `variant` and `size` props;
  rows, toggles and text links that set their own classes (error groups, histogram levels, tag rows, "+ add", the
  launcher search chip) use `variant="plain"`. `type="button"` is no longer written out; submit buttons keep `type="submit"`.
  `logs/styles.ts` is gone (nothing used it). `LogDetail`'s buttons stay ghost, as before.

- Raw `<button>` → `Button`, PR 4 (Project, Features, `StackEditor`): 41 buttons in 13 files, the same way as PR 3 (the old class
  names became `variant` and `size`; rows and text links that set their own classes are `variant="plain"`). `StackCard`'s row
  and header buttons are ghost and secondary icon buttons; `project/stack-buttons.ts` is gone and `ProjectOverview`'s
  `nodeButton` too. `StackCard` keeps `rowButton` for its logs link.

- Raw `<button>` → `Button`, PR 5 (Hosts, Claude, Repos, Plugins, Doctor, Appearance): 41 buttons in 9 files, the same way as PR 3
  and 4. `HostsPage`'s "Forget" is a small destructive button (it had `btn-danger` added by hand). Left as they are: the
  hand-made on/off switch in `ClaudePage` (`variant="plain"`; it should become the shadcn `Switch` in its own step), and the
  `ThemeGallery` cards and `RoleRow` colour swatch, which are `plain` buttons that draw their own look.

- Raw `<button>` → `Button`, PR 6 (Workspaces and the workspace editor): 28 buttons in 10 files (`NewProject`, `WorkspaceDetail`,
  `RepoTable`, `WorkspaceCards`, `WorkspacesPage`, `EditDialogs`, `WorkspaceEditPage`, `Outline`, `Inspector`, `FormView`). The
  repo chips, project cards, outline rows and issue rows are `variant="plain"`. The only raw `<button>`s left are the
  GitHub and Docker Hub pages (Connections redesign) and the frozen `Splash`. `pills.ts` and `buttons.ts` stay: links
  (`<a className={pill}>`) and those two pages still use the names.

- The custom parts with no shadcn version moved from `design/` into `components/ui/`, file names in kebab-case, no logic changes:
  `page-header`, `section-label`, `section-header`, `status-dot`, `status-mark`, `level-mark`, `service-state-mark`,
  `status-strip`, `stage-rail`, `code-block`, `sparkline`, `check-row`, `issue-list`, and the tests of `StatusDot`, `CodeBlock`
  and `SectionLabel` beside them. Every import now says `@/components/ui/...`; the moved files import the rest of the app
  through `@/` too. `design/` keeps the CSS, the tokens, the orb, the intro, `Logo`, `EmptyOrb` and `Splash`.
