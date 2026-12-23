# Docker Hub connections: side sheets and confirm popups

Page: `/connections/docker` (`web/src/pages/DockerHubPage.tsx`). Web only: no Go or API change.
Same pattern as the GitHub page (`dev-plans/2026-12-23-connections-sheets/`).

## What changes

- Rows are read only, each with the "Open →" pill that opens its side sheet.
- The sheet's footer has **Remove** on the left (existing items only), then **Cancel** and **Save**.
- Every removal asks first in `ConfirmDialog`, replacing the inline "Remove / Keep".

| Today | After |
| --- | --- |
| Add account: form under the table | **Add account** button, sheet: Name, Username, Organisations, Access token (optional) |
| No way to edit an account on the page | Sheet: Username and Organisations editable, Name fixed |
| Token buttons in the table cell | In the sheet: new token field, **Test**, **Forget token** (asks first) |
| Token cell | "Token saved" / "No token yet" only |
| Build secret form and list | Table (Name, Value), **Add secret** button, sheet: Name, Value |
| Replace a secret: type its name again | Open the row: Name fixed, new Value, Remove |

## Rules to keep

- **Secrets.** Token and value fields are `type="password"`, start empty, are cleared when the sheet
  closes or the save works, and a saved one is never shown or read back.
- **The name is the key.** The API has no rename (`PUT /docker/accounts/:id`), so Name is read only
  when editing. Adding a name that exists would overwrite it: the sheet refuses it.
- **Two requests.** A new account with a token is saved first, then its token. If the token is
  refused, the account stays and the sheet stays open on it, showing why.
- **Test** uses the saved token, so it is off while the token field holds an unsaved one.
- **Field checks** match `internal/dockerx/accounts.go`: account name `^[a-z][a-z0-9-]{0,39}$`;
  username and organisations `^[a-z0-9][a-z0-9_.-]{1,254}$`, no organisation twice; secret name
  `^[a-z][a-z0-9_-]{0,39}$`. The server stays the authority.
- **Errors** show inside the sheet or popup, which stays open.

## PRs

Measured in changed lines, code and tests. If one passes 500, stop and split before going on.

1. **Shared parts and accounts table** (about 400). Move `OpenPill` and `Section` from
   `pages/github/parts.tsx` to `pages/connections/`. Accounts on `Table`, the add / edit sheet with
   Remove. Token buttons stay in the table cell for now.
2. **Token and Test in the sheet** (about 300). Token field, Test, Forget token with its popup. The
   cell shows the state only. Update `docs/docker-builds.md`.
3. **Build secrets** (about 350). Table and sheet. Delete `pill`, `pillDanger`, `pillPrimary` and
   `pillInput` from `design/pills.ts` if nothing else uses them. Update the shadcn plan.

## Tests

`web/src/pages/docker-pages.test.tsx`: rewrite the account, token and secret cases. New ones:

- Cancel sends no request; a confirmed removal sends exactly one.
- An existing name can't be added again.
- A refused token keeps the sheet open, with the account saved.
- A token or secret value is gone from the page after save and after Cancel.

## Out of scope

- The rest of the canvas redesign (header status line, header primary button).
- The Images pages.
