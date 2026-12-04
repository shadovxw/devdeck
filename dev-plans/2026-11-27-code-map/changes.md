# Code map: changes

## 2026-11-27: plan written

- Read Graphify's source (not only its README) for output location, MCP start-up, ignore rules and Python range. Found: `extract --out DIR`, `GRAPHIFY_OUT`, `graphify-mcp --graph`, Python `>=3.11.5,<3.15`. Not found: `merge-graphs` id handling, the effect of `GRAPHIFY_BACKEND=none` under `--code-only`. Both are checks in plan §8.
- Broke hub §4.11 into five PRs (CM1 to CM5). Open decision for the owner: how Claude reads the maps (plan §7).
- Pipelines step and Flow trace link stay deferred (H5, H12 not built).
- No code changed.
