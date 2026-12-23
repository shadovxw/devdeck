# Changes: Docker Hub sheets and popups

## PR 1: accounts table and sheet

- `OpenPill`, `Section` and `Status` moved to `pages/connections/parts.tsx`, shared with GitHub.
- `pages/connections/DockerAccounts.tsx` (new): accounts on `Table`, each row with "Open →". The
  sheet adds or edits (the name is read only when editing) and removes, behind the popup.
- The token buttons stay in the table cell until PR 2.

## PR 2: token and Test in the sheet

- The sheet has an optional token field, Test and Forget token (behind the popup); the table shows
  only whether a token is saved. A new account saves the account, then its token.
- A typed token is cleared when the sheet closes or the save works.
- `Mark` moved to `pages/connections/parts.tsx`. `docs/docker-builds.md` follows the new steps.

## PR 3: build secrets in a table and sheet

- `pages/connections/BuildSecrets.tsx` (new): secrets on `Table` with "Open →"; the sheet adds one
  or replaces its value (name read only), and removes it behind the popup. A typed value is cleared
  when the sheet closes. Neither "Add" button works until the list is read, so a name already taken
  can't be overwritten.
- The page's own `Section` and last inline forms are gone; `pillInput` is deleted. The other `pill*`
  names stay: the Hosts, Images and Repos pages still use them.
