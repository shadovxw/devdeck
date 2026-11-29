# Changes

- `StacksPage.tsx` is split into `pages/project/StackCard.tsx`, `ProjectRun.tsx` (list and Add stack), `stack-buttons.ts` and `StacksRedirect.tsx`.
- `ImagesPage.tsx` exports `ImagesView`, which can show one project. In a project it has no page header or summary, and no **Clear** on build history, because that clears every project's builds.
- `nav.ts`: no Stacks entry; the family is Logs · Resources · Images. Links that pointed at `/stacks` now point at Projects or a project's Run tab.
- The tests for the Stacks page now run against the Run tab. One new test covers the Images tab.
- As on the Images page, leaving a project’s Images tab hides a running build’s output. That build still finishes on the server, but queued builds that have not started are dropped.
