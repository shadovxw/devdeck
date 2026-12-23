# Changes: Docker Hub sheets and popups

## PR 1: accounts table and sheet

- `OpenPill`, `Section` and `Status` moved to `pages/connections/parts.tsx`, shared with GitHub.
- `pages/connections/DockerAccounts.tsx` (new): accounts on `Table`, each row with "Open →". The
  sheet adds or edits (the name is read only when editing) and removes, behind the popup.
- The token buttons stay in the table cell until PR 2.
