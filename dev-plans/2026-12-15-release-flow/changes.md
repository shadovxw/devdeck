# Changes: release flow

- Added `docs/release-flow.md`, a guide to the whole path from a tag to a running container (it shows in the app's Docs and to Claude through `get_guide`). Listed after `remote-versions` in `docs/guides.go` and in the README table.
- Added `plan.md`: the pains, what the code showed (builds are one at a time because of the web queue, not the server), and a proposed split into PRs.
- No code changed.
