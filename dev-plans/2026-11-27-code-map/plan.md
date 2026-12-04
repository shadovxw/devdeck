# Code map: a Graphify map for any project, built from devdeck

> 2026-11-27 · milestone H11 of the [hub plan](../2026-11-21-desktop-hub/plan.md) (§4.11), now planned in detail · status: **plan. Nothing built.** Needs the owner's OK on the PR breakdown (§6) and on the open decision (§7).

## 1. The job

Give any project in devdeck (one repo or a workspace of many) a **code map**: a queryable graph of its code (who calls what, who imports what), built locally, kept out of the repos, and readable by Claude, so a session answers "what calls X" or "what breaks if I change Y" from the map instead of grepping file by file.

It must work the same for a demo shop (`examples/workspaces/acme-shop`) and for a private workspace of fifteen services. devdeck stays generic: nothing here names a product.

## 2. What Graphify is, checked 2026-11-27

[Graphify](https://github.com/Graphify-Labs/graphify) (Apache-2.0, PyPI `graphifyy`, CLI `graphify`, branch `v8`, version 0.9.121 when read). Facts that shape the design, with where each was read:

| Fact | Source | Effect on the design |
|---|---|---|
| Needs Python `>=3.11.5,<3.15` | `pyproject.toml` | Doctor must check the Python version Graphify runs on, not only that `graphify` exists |
| `graphify extract <path> --code-only` indexes code with tree-sitter and **skips docs, papers and images**, no API key | `__main__.py` help text | The default mode. Used **together with** `GRAPHIFY_BACKEND=none` (belt and braces; the env var's exact effect was not found in source, only in the README) |
| `extract --out DIR` writes `<DIR>/graphify-out/` | `__main__.py` help text | Output can live **outside** the repo with no copying |
| `GRAPHIFY_OUT` (env, absolute path accepted, read at import) sets the output folder | `paths.py` | Second mechanism for `update`, `query`, `graphify-mcp`, which have no `--out` |
| `update <path>` has `--force` and `--no-cluster` only | `__main__.py` | Rebuilds run with `GRAPHIFY_OUT` set; to be proven by the fake-binary test and one real run (§8) |
| `query "<q>" --graph <path>`; exit 0 answer, 3 ambiguous, 4 no match | `__main__.py` | devdeck can query a map anywhere |
| `graphify-mcp [graph_path]` or `--graph PATH`; `--transport stdio` default; HTTP binds `127.0.0.1` | `serve.py` | One MCP server per map file, started by Claude Code over stdio |
| Respects `.gitignore` and `.graphifyignore`, plus `$GIT_DIR/info/exclude`; skips `node_modules`, `dist`, `build`, `target`, `.venv`, `.git`; lock files and `.env`/`*.pem`/`*.key`-style files by name | `detect.py` | Little to configure; a repo can add `.graphifyignore` itself. `bin`, `out`, `coverage` are pruned only with a marker, so a committed `server.exe` or `coverage.out` may still be read |
| `graphify install`, `graphify claude install`, `graphify hook install` edit `CLAUDE.md`/`AGENTS.md` and add hooks and git hooks | README, `__main__.py` | **devdeck never runs them** (as in hub §4.11) |
| `merge-graphs a.json b.json [--out path]` | `__main__.py`, README | **Not found:** whether node ids are namespaced by repo. Test with two repos that share `cmd/main` and `internal/config` before slice 4 is built (§8) |

Not read: the body of `graphify/cli`, `graphify/install`, `merge`. Everything marked "to be proven" is a test in the slice that depends on it, not an assumption.

## 3. Decisions (carried from hub §4.11, plus what the check added)

1. **devdeck runs it, never ships it.** Doctor checks, shows the install command, and the install stays the owner's (`pipx install graphifyy==<pinned>` or `uv tool install`; `[mcp]` extra only if the MCP route is chosen, §7). Pinned to a release at least two weeks old, bumped on purpose.
2. **Off by default.** Nothing runs until a repo is switched on.
3. **Code-only, nothing leaves the machine.** Fixed arguments `--code-only`, and an **allowlisted environment** (not the parent's): `GRAPHIFY_BACKEND=none`, `GRAPHIFY_QUERY_LOG_DISABLE=1`, `GRAPHIFY_OUT=<map folder>`, and only the PATH/HOME-type variables the program needs. No provider key passes through, so auto-detection of a key is impossible.
4. **Maps live in devdeck's data folder**: `<data>/maps/<workspace>/<repo>/graphify-out/`. Nothing is written into a repo. If a run still leaves a file in a repo (for example a `.graphifyrc` or `.graphify_root`; unknown), the runner reports it and Doctor warns; it never deletes inside a repo.
5. **A mode per repo**, in `workspace.yaml`: `off` (default), `code`, or `code_docs` with the provider named (the owner's explicit switch; hub §4.11). `code_docs` is the only mode that drops `--code-only` and the env lock, and it shows a confirmation naming the provider.
6. **Read-only toward the repo.** The runner reads the repo and writes the data folder. Exec with fixed arguments and no shell; the repo path comes from the workspace, never from a request.
7. **Generic.** Names in code, docs, tests and fixtures are `acme`, `demo-api`, and so on.

## 4. What the owner sees

- **Doctor:** a *Code map* group: Graphify found, its version against the pinned one, Python in range. Fix line = the install command to copy.
- **Repo page:** a **Code map** block: mode, **Build** / **Rebuild**, when it was built, size (nodes, edges, files), the report (`GRAPH_REPORT.md`) rendered, and an **Open graph** link to `graph.html` (served read-only from the data folder, loopback only).
- **Workspace page:** **Merge maps** into one map of all repos that have one (`merge-graphs`), with the caveat that links through HTTP or NATS are runtime, not code (Flow trace's job).
- **Claude:** see §7.

## 5. Where it plugs into the code

| Piece | Existing code to follow |
|---|---|
| Doctor check | `internal/doctor/claude.go` (probe on the builder, `exec.LookPath`, `Check` with `Fix`), `internal/doctor/doctor.go` groups |
| Runner | `internal/supervisor/command.go` for exec without a shell; `internal/dockerx` for how a child tool is wrapped and tested; a **fake `graphify` binary** in `testdata` like `internal/supervisor/testdata` |
| API | `internal/api/` (one file per area, `*_test.go` beside it) |
| Config | `internal/workspace/types.go` (`Repo`), `schemas/`, `validate.go` |
| Guide | `docs/*.md` embedded by `docs/embed.go`, served by `get_guide` and **Docs** in the app |
| Claude | `internal/mcp/tools.go`, the *Claude access* switches in `internal/api/connector.go` |
| Web | the Repos page under `web/src/pages/` |

## 6. PR breakdown (each about 300 to 500 changed lines; builds and passes tests alone)

| PR | Content | Depends on |
|---|---|---|
| **CM1** | Doctor *Code map* checks (Graphify found, version, Python range) + guide `docs/code-map.md` + `get_guide` test | none |
| **CM2** | `internal/codemap` runner: fixed args, allowlisted env (`GRAPHIFY_BACKEND=none`, `GRAPHIFY_OUT`), output under `<data>/maps/<ws>/<repo>/`, stray-file check, status/report reader; API `POST build`, `GET status`, `GET report`; tests against a fake binary | CM1 optional |
| **CM3** | Repos page UI: mode text, Build/Rebuild, state, rendered report, graph link; Vitest | CM2 |
| **CM4** | `mode` per repo in `workspace.yaml` (schema, validation, `code_docs` provider confirmation); workspace **Merge maps** (after the id-collision test, §8) | CM2 |
| **CM5** | Claude access, per the decision in §7 | CM2 |

Deferred, on purpose:
- **Pipelines step *Rebuild code maps* after *Pull all*:** H5 (Pipelines) is not built.
- **Link to Flow trace:** H12 is built last by the owner's choice; this plan leaves one field (a function id per map node) for it.

The hub order stays: H7, then H1; H11 is "any time". Nothing here moves a milestone.

## 7. Open decision for the owner (slice CM5)

How Claude reads the maps:

- **A. Register `graphify-mcp` per map** (`--graph <path>`, stdio) in Claude Code, with preview, confirm and undo, as hub §4.11 says. Gives all of Graphify's tools (`query_graph`, `affected`, `shortest_path`, `get_node`, …) and nothing for devdeck to maintain; needs the `[mcp]` extra; a second connector next to devdeck's; **bypasses the Claude access switches**, so access to a map is controlled by whether it is registered.
- **B. Add map tools to devdeck's own MCP server** (`code_map_query`, `code_map_path`, `code_map_explain`) that call `graphify query/path/explain --graph <path>`. One connector, one switch on the *Claude access* page (default off), the same read-only rules; fewer tools, and a subprocess per question.

Recommendation: **B**, because the whole connector is built on "Claude reads what devdeck shows, with switches", and a map of private code deserves the same switch as logs. A can still be offered as a copy-and-paste snippet in the guide for people who want the full tool set.

## 8. Checks before code

1. One real run on a **public** repo with the pinned version, to see which files land where: `--out`, `GRAPHIFY_OUT`, any `.graphifyrc`/`.graphify_root` in the source folder, and whether `update` honours `GRAPHIFY_OUT`.
2. `merge-graphs` on two repos that share path names: are node ids namespaced? If not, CM4 prefixes ids itself before merging.
3. Does `GRAPHIFY_BACKEND=none` change anything under `--code-only`? Keep both either way.
4. Windows: the `graphify` shim and the data folder path (spaces, long paths).

## 9. Done when

Same as hub §4.11: a Go repo and a frontend repo each get a map from the Repos page with no network traffic, the report shows on the page, and a Claude session in that workspace answers "what calls X" from the map. Plus: no file appears in either repo's `git status`.
