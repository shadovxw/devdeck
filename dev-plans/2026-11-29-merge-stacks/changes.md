# Changes

- `StacksPage.tsx` is split into `pages/project/StackCard.tsx`, `ProjectRun.tsx` (list and Add stack) and `stack-buttons.ts`.
- `LogsPage.tsx` keeps only `LogsView` and the address helpers. `ProjectLogs` keeps the stack and filters in the address.
- `ImagesPage.tsx` keeps only `ImagesView`, one project's. The summary cards are gone; the filter chips still show counts.
- `History.Clear` takes a workspace; empty clears all.
- `pages/project/OldPageRedirect.tsx` redirects the three old addresses.
- `nav.ts`: Stacks, Logs and Images are removed. Resources is a plain unbuilt page.
- Tests for the old pages now run against the project tabs.
- Leaving the project while a build runs hides its output; that build finishes on the server, but queued builds that haven't started are dropped.
