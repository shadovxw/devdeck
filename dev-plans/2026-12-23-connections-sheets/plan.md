# GitHub connections: side sheets and confirm popups

Page: `/connections/github` (`web/src/pages/GitHubConnectionPage.tsx`). Web only: no Go or API change.
This is the GitHub part of "Connections pages: redesign" in `dev-plans/2026-12-10-shadcn-ui/plan.md`.

## What changes

- Adding and editing happen in a right-hand `sheet`, with **Cancel** and one primary button pinned at
  the bottom.
- Every removal asks first, in a shadcn `alert-dialog` (the dialog made for confirmations).
- Table rows become read only. Each has an "Open →" pill that opens its sheet, where Remove (and, for
  a profile, Check access) live.

| Today | After |
| --- | --- |
| Add a connection: empty row in the table | Sheet: Id, GitHub account, Commit name, Commit email |
| Add a rule: empty row in the table | Sheet: Pattern (with what it covers), Profile |
| Add account: box under the accounts | Sheet: the `gh auth login` command, Copy, Close |
| Remove: happens at once, in the draft | Popup, then saved |
| Helper set up / undo: inline confirm | The same popup |
| Save changes / Discard bar | Gone: each sheet and popup saves itself |

## Rules to keep

- **Save model.** The API takes the whole config (`PUT /git/config`), so build it from the server's
  copy plus the one change. A sheet closes only when the save succeeds.
- **Removing a profile that rules use.** The server rejects a rule with no profile. The popup lists
  those rules and removes them in the same save.
- **Renaming a profile id.** Update its rules in the same save.
- **Errors** show inside the sheet or popup, which stays open. `AlertDialogAction` closes on click by
  default, so it needs `preventDefault`.
- **Field checks** match `internal/gitx/config.go`: id is lowercase letters, digits and dashes,
  starts with a letter, up to 40, not already used; name up to 100; email optional but well formed;
  pattern and profile required on a rule. The server stays the authority.
- **Pinned footer.** Header, a scrolling body (`min-h-0 flex-1 overflow-y-auto`), then `SheetFooter`.
  Do not scroll the whole `SheetContent`, or the buttons scroll away.
- **Look.** `alert-dialog.tsx` is still stock shadcn (border, rounded, `bg-black/50`). Re-skin it with
  tokens (`bg-scrim`, the float surface and shadow) to match the current sheet.

## PRs

Each is about 300-500 changed lines, builds and passes tests by itself.

1. **Confirm popups.** Re-skin `alert-dialog`, add a small `ConfirmDialog`, use it for Remove
   profile, Remove rule and helper set up / undo. The draft stays, so the two removal popups say the
   change applies on Save changes. Removing a profile also drops its rules.
2. **Profiles.** A small sheet-form shell, profiles on `Table` with `MoreMenu`, add and edit sheets
   that save at once, the "Add account" sheet. Rules still use the draft, so profile actions are
   disabled while it is unsaved (the draft resets when server data changes, which would lose edits).
3. **Rules.** Rules on `Table` with `MoreMenu` and a sheet. Delete the draft, the Save bar, and this
   page's `pill*` and `cell` classes.

PR 1 and PR 2 landed together in one commit.

## Tests

`web/src/pages/git-pages.test.tsx` waits on and edits the inline fields, so most GitHub page tests are
rewritten along the way. New cases:

- Cancel, in a sheet or popup, sends no request.
- Confirm sends exactly one.
- Removing a profile drops its rules; renaming one updates them.
- A refused save keeps the sheet open and shows why.

## Out of scope

- Docker Hub (`/connections/docker`): same pattern, planned after PR 3 reusing these pieces.
- The rest of the canvas redesign (header status line, header primary button, account cards).
