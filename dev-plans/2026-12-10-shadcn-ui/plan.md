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

## To do

- [ ] `Tabs`, `FamilyTabs` → `tabs` (about 3 pages)
- [ ] `Menu` → `dropdown-menu` (about 2 pages)
- [ ] `Tag`, `StatusPill` → `badge`
- [ ] `EmptyState`, `QuietEmpty`, `NoResults` → `empty` (11 pages)
- [ ] `ErrorView` → `alert`
- [ ] `DataTable` and raw `<table>` → `table` (12 files)
- [ ] Raw `<input>` → `Input` (10 files), raw `<select>` → `Select` (5 files)
- [ ] Raw `<button>` → `Button` (52 files; check each one's own classes and sizes; the biggest step)
- [ ] Move the custom parts with no shadcn version into `components/ui/`: `PageHeader`,
      `SectionLabel`, `StatusDot` and the other marks, `CodeBlock`, `Sparkline`, `CheckRow`,
      `IssueList`
- [ ] Rebuild the page-specific cards (`StackCard`, `HostCard`, `ConvertCard`, `WorkspaceCards`) on `card`
- [ ] Delete what is left in `design/` and update `CLAUDE.md` (UI section) and the design docs

## Stays as it is

The frozen brand parts: `Logo`, `Splash`, `BootSequence`, the orbs, `Intro`, `CardFan`
(`design/intro/`, the logo; see CLAUDE.md).

## Open notes

- `design/world/` (the 3D dot layer) is no longer mounted by any page; delete it or keep it.
- A fine-line texture remains on the project graph nodes (`pieces.css`), and the `--scanline`
  token is still in the theme code; remove them if the lines are not wanted there.
- Pages show no dots except Home (Home draws its own, `design/DotLens.tsx`).
