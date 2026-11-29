# Stacks move into Projects

> 2026-11-29 · status: built.

## Why

Stacks and Projects were two pages about the same thing: a project's Run tab already showed the same stack cards. This is the next step of the projects plan (`dev-plans/2026-11-22-projects` §9 and §10).

## What

- The Stacks page goes. A project's **Run** tab does all of it, including **Add stack**.
- A project gets an **Images** tab (§4.3 of the projects plan): its own images and builds.
- Logs, Resources and Images stay as pages across all projects. Logs now heads that family.
- `/stacks` redirects to the Run tab of the project in `?workspace=`, else the current one, else Projects.
- The running-stacks dot moves to **Projects** in the sidebar. The `G S` shortcut is gone.

## Not included

A Resources tab in a project: the page isn't built yet (Phase 5).
