# Node controls on the Overview canvas

Goal: on a project's Overview canvas, every node that runs something gets **Stop/Start** and **Restart** buttons, so after editing one repo you restart only that node, not the whole stack.

## What already exists (no backend work)

- `internal/api/stacks.go` already has `POST /workspaces/:id/stacks/:stack/services/:service/{start,stop,restart}`.
- `web/src/lib/queries.ts` already has `useStartService`, `useStopService`, `useRestartService`.
- `web/src/pages/project/StackCard.tsx` already shows these per service on the Run tab (Square / Play / RotateCw), with the `stoppable` / `startable` state lists and `useWritesPaused`.
- Gap: `Supervisor.RestartService` returns `ErrNoSuchService` for compose services (start/stop work on them).

## Decisions

1. **"Pause" is Stop.** The supervisor runs processes and compose containers; it cannot freeze them. One toggle button: Stop when the node is up, Start when it is down. Same Square/Play icons as the Run tab.
2. **Restart touches only that node.** "Starts after" only orders the first start; restarting a node does not restart its dependents or its dependencies.
3. **A repo node folds several services** (`GraphNode` has no service ids today). Buttons act on all of that repo's services: Stop if any is stoppable, Start if any is startable, Restart restarts each non-compose service.
4. **Compose services: no Restart button** (matches the Run tab). Stop and Start still work. Open question: add a stop+start Restart for compose later.
5. **No run, no controls.** The endpoints 404 when the stack isn't running, so buttons are disabled with a tooltip ("Start the stack first"). Nodes that run nothing (git-only repos) show none.

## Changes (one PR, roughly 250 lines incl. tests)

1. `web/src/lib/project-graph.ts`: add `services: { id: string; compose: boolean; state: string }[]` to `GraphNode`, filled from `defs` and `live()`.
2. Move `stoppable` / `startable` out of `StackCard.tsx` into a small shared module (`web/src/lib/service-state.ts`) and import from both.
3. `ProjectOverview.tsx`:
   - `Card` gets a small actions group (`data-ui="flow-actions"`) built from `buttonVariants({variant:"ghost", size:"icon-sm"})`.
   - Buttons call `stopPropagation` and carry `nodrag nopan` so a click does not open the tab (`onNodeClick`) or pan the canvas.
   - Wire `useStartService` / `useStopService` / `useRestartService` with `{workspace, stack: mode, service}`; run per service id for folded repos.
   - Respect `useWritesPaused`; show a spinner on the node while pending; show errors in the existing "Needs a look" list.
4. `web/src/design/pieces.css`: lay out the actions inside the node (`--sp-*` tokens, no borders, cut corners). Nodes are 210x58 and labels already truncate, so reveal the actions on hover and `:focus-within` in the right slot over the dot, and keep them reachable by keyboard. Check the layout at the default zoom before settling; widen `NODE_W` only if hover-reveal feels cramped.
5. Tests (Vitest):
   - `project-graph` test: nodes carry their services and states.
   - `ProjectOverview` test: Stop/Start/Restart post to the right URLs, a folded repo posts once per service, buttons are disabled with no run, the compose node has no Restart, a button click does not call `onOpen`.
6. Docs: `changes.md` next to this plan; one line in the Overview section of `dev-plans/2026-11-22-projects` §4.3, which currently says the canvas is read-only.

## Not in this PR

- Restarting dependents ("restart this and everything after it").
- Compose Restart (stop+start).
- Remote host stacks (`hosts.ts` has its own action path).
