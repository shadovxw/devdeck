# Changes: GitHub connections sheets and popups

## PR 1: confirm popups

- `components/ui/confirm-dialog.tsx` (new): asks before a change, on `alert-dialog`. It stays open
  until the caller closes it, so a refused change shows its error there. Focus goes back to the
  button that opened it.
- `alert-dialog.tsx` re-skinned with tokens (no border or rounding, `bg-scrim`, float surface and
  shadow); `looks.css` gives it the same glass as the sheet.
- GitHub page: Remove profile and Remove rule ask first; removing a profile also removes the rules
  that use it. Helper set up / undo use the same popup instead of the inline confirm.
- The draft stays until PR 3, so a removal still needs Save changes, and the popup says so.

## PR 2: profiles in a table, added and edited in a sheet

- `components/ui/form-sheet.tsx` (new): the right-hand sheet with a scrolling body and pinned
  buttons. `use-return-focus.ts` (new) is shared with `ConfirmDialog`.
- `pages/github/Profiles.tsx` (new): profiles on `Table` with a `MoreMenu` per row (Edit, Check
  access, Remove…). Add, edit and remove save at once; a rename or removal updates the rules in the
  same save.
- `pages/github/parts.tsx` (new): `Section` and `Status`, moved from the page. `idFromLogin` moved
  to `lib/git.ts`.
- "Add account" opens a sheet with the `gh auth login` command.
- Rules are still a draft; while it is unsaved, adding, editing and removing profiles is off, since
  a profile save would reset it.

## PR 3: routing rules in a table, added and edited in a sheet

- `pages/github/Rules.tsx` (new): rules on `Table` with a `MoreMenu` per row (Edit, Remove…). Add,
  edit and remove save at once. The sheet checks the pattern as `ValidMatch` does.
- The draft, the "Save changes" bar and the profiles' lock are gone. `reach` moved to `lib/git.ts`.
- The GitHub page no longer uses `design/pills.ts`; `squareAdd` and `pillSelect` were removed from it.
- Rows: the `MoreMenu` is replaced by an "Open →" pill (bordered and see-through, as asked, though
  the look elsewhere is borderless). Remove is in the sheet's footer, still behind the popup, and
  "Check access" is in the profile sheet.
