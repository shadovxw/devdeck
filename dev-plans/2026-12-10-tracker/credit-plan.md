# Tracker: crediting Focalboard

The tracker (`internal/tracker/`, `web/src/tracker/`) is ported from Focalboard
(© 2015-present Mattermost, Inc., AGPL-3.0 for the server and webapp). This plan
keeps only what the licence needs, and keeps product branding out of the UI.

## What is required (keep)

1. **Licence text.** Root `LICENSE` with the AGPL-3.0 text. Because the tracker is
   AGPL, devdeck as a whole is AGPL-3.0 while it contains this code.
2. **Upstream notices.** `third_party/focalboard/LICENSE.txt` and `NOTICE.txt`,
   restored as they were in commit `0786f2f`.
3. **Copyright headers** in every copied file, unchanged:
   `// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.`
   `// See LICENSE.txt for license information.`
4. **"Changed" notes.** AGPL §5a: modified files say they were changed. The
   existing `// Changed for devdeck: …` lines stay.
5. **Source offer.** AGPL §13: anyone using it over a network can get the source.
   devdeck is local-only (`127.0.0.1`), so the public repo covers this.

## Credit (short, visible)

- **README → Licence:** one line: devdeck is AGPL-3.0; the tracker is ported from
  [Focalboard](https://github.com/mattermost-community/focalboard), © Mattermost,
  Inc., with its notices in `third_party/focalboard/`.
- **Settings → About** (later): a one-line "Tracker based on Focalboard (AGPL-3.0)"
  with a link, in a tooltip if space is tight.

## Not needed (leave out)

- Focalboard or Mattermost logos and product names in the tracker UI. Their names
  are trademarks; the feature stays **Tracker**. Credit text is fine, branding is not.
- Renaming internal identifiers (`focalboard_*` storage keys, `.focalboard-body`,
  `isMattermostAuth`): harmless, and renaming resets saved settings.
- Removing the `github.com/mattermost/*` and `@mattermost/compass-icons`
  dependencies: they are separate libraries under their own licences.

## Steps

1. Restore `LICENSE` and `third_party/focalboard/` from `0786f2f`:
   `git restore --source=0786f2f -- LICENSE third_party/focalboard`.
2. Put the copyright headers back in the copied files (restore them from
   `0786f2f`, keeping today's other edits).
3. Revert today's comment and plan-doc rewording ("upstream" back to Focalboard).
4. Restore the README Licence section and update `changes.md`.
5. Check: `go build ./...`, `go test ./internal/tracker/...`, the web type-check,
   and `grep -L "Mattermost, Inc" ` over the copied files lists only new files.
