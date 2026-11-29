# Stacks, Logs and Images move into Projects

> 2026-11-29 · status: built.

## Why

Stacks, Logs, and Images and tags were pages of their own about things that belong to a project. This is the next step of the projects plan (`dev-plans/2026-11-22-projects` §9 and §10). It also replaces §9's idea of keeping cross-project views for logs and images.

## What

- The Stacks, Logs and Images pages go. A project's **Run**, **Logs** and **Images** tabs do all of it, including **Add stack**.
- The log stack and filters are in the project's address (`?tab=logs&stack=…`), so a view can still be bookmarked, shared and reported to Claude.
- Build history is a project's own. **Clear** removes only that project's builds (`DELETE /images/builds?workspace=`).
- Once opened, the Images tab stays mounted while you use the project's other tabs, so queued builds aren't lost.
- `/stacks`, `/logs` and `/images` redirect to the tab of the project in `?workspace=`, else the current one, else Projects. Other parameters are kept.
- The running-stacks dot moves to **Projects** in the sidebar. The `G S`, `G L` and `G I` shortcuts are gone.

## Not included

- Resources isn't built yet (Phase 5). It stays under Coming soon and becomes a project tab when it's built.
- There is no view of logs or images across projects. Overview still shows everything that runs. (Changed later the same day: Overview shows the computer, with one line about running stacks. See [the machine-overview plan](../2026-11-29-machine-overview/plan.md). Resources left Coming soon with it.)
