# Changes: node controls on the Overview canvas

- `web/src/lib/project-graph.ts`: every `GraphNode` now lists the `services` it runs (id, compose or not, live state).
- `web/src/lib/service-state.ts` (new): `stoppable` / `startable` moved out of `StackCard.tsx` so the canvas and the Run tab agree on which states can be stopped or started.
- `web/src/pages/project/ProjectOverview.tsx`: `NodeActions` adds Stop/Start and Restart to each node that runs something. They call the existing per-service endpoints for that node's services only. Disabled until the stack runs, while writes are paused, and while the node is busy. No Restart for compose files. Failures land in "Needs a look".
- `web/src/design/pieces.css`: the buttons sit over the node's right end and show on hover or keyboard focus.
- Tests: `project-graph.test.ts` (services per node), `node-actions.test.tsx` (buttons, disabled states, compose, click doesn't reach the node).

Why: after changing one repo you restart just that node, not the whole stack. "Pause" is Stop: devdeck can't freeze a process.
