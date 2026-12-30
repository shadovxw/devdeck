# Next level: easy setup, working Flows, clearer UI

> Status: **proposal (2026-12-30). PRs 1 to 4 are built** ([changes](changes.md)); the rest is not.
> Builds on: main plan [Phase 7](../00-implementation-plan.md) (flows and runs) and 12.5 (first-run wizard), [projects](../2026-11-22-projects/plan.md), [machine setup](../2026-11-29-machine-setup/plan.md), [switchboard](../2026-11-21-switchboard/plan.md).
> Based on reading the code, the plans and two screenshots in `site/img`. The app was not run, so check anything marked *check* first.
> Updated the same day after a second read of the code: the Run tab (§3.1, §5.1), a single repo's root (§3.3), and the file new projects use (§3.3, §10).

## 1. Summary

1. **Setup first.** Today a new user can create a project but can't run it without writing YAML. Fix that before adding anything.
2. **Then make Flows real.** The file format exists; the engine, run history and builder do not. Automate what devdeck can see on this machine, not hundreds of web services.
3. **UI libraries last.** Take a few parts, restyled. Most of the seven don't fit.

**The goal:** a new user goes from installer to their own app running in five minutes, without seeing YAML or opening a terminal.

## 2. What is there today

| Area | State |
|---|---|
| Stacks, logs, git accounts, Docker builds, remote hosts, Claude connector | Built. This is the strong part |
| New project (scan a folder, tick repos, name it) | Built, but it creates **no stack** |
| Machine setup, first-run wizard | Planned, no code |
| Flows | Schema, validation and one example. No engine, no API, no page |
| Plugins | Three: git, docker, systemmetrics. None offers an action, so a flow has nothing to call |
| Scripts | Built: runs steps per repo. Keeps the last 20 runs, in memory only |

## 3. Setup

### 3.1 What goes wrong for a new user

| # | Problem | Where |
|---|---|---|
| 1 | **Picking a single repo fails.** The form says "One repo, or the folder that holds several", but the scan refuses a folder that is itself a repo | `NewProject.tsx`, `workspace/scan.go` |
| 2 | **A new project can't run.** No stack is created, and with no stack the Run button isn't shown at all, with no reason given. "Add stack" is on the Run tab, which has no icon of its own: with no stack, the main way in is a link in the empty Logs tab | `ProjectDock.tsx`, `ProjectRun.tsx` |
| 3 | **"Add stack" is a YAML box**, prefilled with a Go service even when the repo is Node | `StackEditor.tsx` |
| 4 | **The example can't be started**, so there is no way to try devdeck before setting it up | `ProjectDock.tsx` |
| 5 | **Health needs a project first**, so a missing tool is found late | `DoctorPage.tsx` |
| 6 | **Health's fixes are text to copy**, not buttons | `check-row.tsx` |
| 7 | **Four words for two ideas:** project and workspace, stack and run mode | everywhere |
| 8 | **The README says "Phase 0"** and "everything else is still planned" | `README.md` |

### 3.2 Detect how each repo runs

A new package, `internal/detect`, reads a repo and returns suggested services. It never runs anything and never changes a file.

| Finds | From | Suggests |
|---|---|---|
| Node app | `package.json` scripts: `dev`, then `start` | `kind: node` and the command, using npm, pnpm, yarn or bun by lockfile |
| Go app | `cmd/*` folders with `package main`, or `main.go` at the root | `kind: go`, one service per program |
| Python app | `pyproject.toml`, `manage.py`, common FastAPI or Flask entry files | `kind: python` |
| Databases, queues | compose files | `compose:` with those services |
| Port | the script itself (`--port`), `vite.config`, `.env.example`, compose when it builds the code | `port` and a TCP ready check |
| Env file | `.env.example` present, `.env` missing | a setup step, not a guess |

Rules:

- **Show where each value came from** ("from package.json"), so the user can judge it.
- **Never guess silently.** An unknown port stays empty with a question beside it.
- **Look one level down** for monorepos (`apps/*`, `services/*`), and in the usual folders of a split app (`web`, `frontend`, `backend`, `server`, `api` and the like).
- **When two files disagree** about a port, leave it empty.
- **Reuse** the database reader (`databases.ParseCompose`). `scripts.Found` turned out not to fit: it always suggests npm and drops the script's text, which is where a port may be.
- Reading the port from `.env.example` is fine. Values from a real `.env` are never shown.

### 3.3 The new flow

1. **Pick a folder**: one repo or many.
2. **Check what was found**: one row per service, with command, port and on/off. Editable fields, no YAML.
3. **Fix what's missing**: only the checks these services need, each with a button.
4. **Start**: services turn green one by one, then "Open app".

PR 3 built steps 1 and 2. Step 3 is a line of text for now (the buttons are §3.4, PR 5), and creating opens the project, where Run starts it.

"Show the file" stays for people who want it. The same form replaces the YAML box in "Add stack", with YAML as a second tab. Editing a stack stays YAML: the form can't read back a file that was changed by hand.

**A single repo:** the project's root is the repo's **parent folder**, with that one repo listed in it. Making the repo itself the root (`path: .`) also passes the path checks, but devdeck saves `<project>.code-workspace` in the root. That would put an untracked file in the repo, and scripts skip a repo with uncommitted changes before any step that would change it.

**The file:** new projects stay `workspace.yaml`, with each run mode in `stacks/<name>.yaml`. Moving them to `project.yaml` is a separate, later PR (§10, question 3).

### 3.4 Fix buttons in Health

Give each check an optional **action** beside today's text. The page sends only the check's id and any values the action asks for; the server decides what runs. The page never sends a command.

| Action | Notes |
|---|---|
| Install a tool | winget, from the plugin manifest. Shows the exact command first |
| Clone a missing repo | `gitx.Clone` exists |
| Create `.env` from the example | a masked form for the empty values comes first, so the file is written once |
| Set the git name and email | asks only for what is missing |
| Sign in to AWS | the endpoint exists for hosts |
| Connect Claude Code | same as `devdeck mcp install` |

Every action is confirmed, then the check runs again by itself. Health must also work with **no project**, checking just the basics: git, Docker and `gh`.

PR 5 built all six, and Health without a project.

### 3.5 A demo that runs

Ship one small demo that starts with one click and needs neither Docker nor an account. It is the quickest way to show what devdeck does, and it gives the website something real to record.

Built in PR 6. Its services are part of devdeck itself, so it needs no other tool at all.

### 3.6 Words

| Use | Instead of |
|---|---|
| Project | workspace |
| Run mode | stack |
| Health | Doctor |

Screen text only. File names and API paths stay as they are until the planned rename.

## 4. Flows

### 4.1 What it should be

n8n connects web services. devdeck's advantage is that it sees your repos, processes, logs, ports, branches and containers. **Flows should automate the developer's own machine.**

Starter flows, in order of usefulness:

1. **Before a PR:** tests, lint, secret scan, for each changed repo.
2. **Morning sync:** fetch, pull clean repos, install changed dependencies, start the stack.
3. **Service crashed:** collect the last logs, ask Claude why, notify, offer a restart.
4. **Release:** build, push, deploy, check health, offer a roll back.
5. **Weekly tidy:** list old branches and unused images, then ask before removing.

Write the engine rather than embedding n8n. n8n is source-available, not open source: its [license](https://github.com/n8n-io/n8n/blob/master/LICENSE.md) limits commercial use and redistribution. It would also add a second app to run beside devdeck. Calling an n8n webhook from a flow step is fine for people who already use it.

### 4.2 Changes to the format

Every step had to be `uses: plugin.action`, and no plugin has actions. So the format got `run`, `writes`, `on_failure` and `if_exists` (PR 7). The new triggers come in PR 10:

- **`run:`** a command in a repo, without a shell, as scripts do now. A step has either `uses` or `run`.
- **`writes:`** whether the step changes something. Commands count as writing unless marked otherwise.
- **`on_failure:`** steps to run when the flow fails.
- **`if_exists:`** a file of the repo, such as `go.mod`; without it the step is skipped. Added in PR 7a, so one flow fits repos of different kinds.
- **Triggers:** `file` (paths, debounced) and `event` (service crashed, build finished), beside `manual` and `schedule`.

```yaml
version: 1
name: api-crashed
trigger:
  event: service.failed
steps:
  - id: logs
    uses: logs.tail
    inputs: { service: "{{ event.service }}", lines: 200 }
  - id: explain
    uses: claude.ask
    needs: [logs]
    inputs: { prompt: "Why did this service stop?", context: "{{ steps.logs.outputs.text }}" }
  - id: restart
    uses: stack.restart
    needs: [explain]
    approval: true
    inputs: { service: "{{ event.service }}" }
```

This is a sketch: none of these actions or the `event` trigger exist yet.

### 4.3 The engine

Built in PR 7 (`internal/flow`): order, a limit of two steps at once, timeout, cancel, live output, history, interrupted runs and masking. Still to come: retries and re-run (PR 9), and giving a step a secret by name (PR 11). A flow that uses `uses`, `approval`, `gate` or `retries` is refused with the reason, never run in part.

- **Order:** run steps by `needs`, in parallel where possible, with a limit. The supervisor already works out start levels; use the same idea.
- **Each step:** timeout, retries, cancel, live output.
- **Re-run from the failed step**, keeping earlier outputs.
- **History in SQLite:** `flow_runs` and `flow_steps`, so runs survive a restart. Script runs are in the same tables, marked as scripts, and keep their own tab and commands.
- **Interrupted runs** are marked as such on the next start, never resumed silently.
- **Secrets** are given by name and masked in output and history.

One trap: the event bus drops the oldest event when a listener falls behind, and the supervisor publishes a whole stack's status, not single crashes. The crash trigger should compare states and re-read the current one, not count on seeing every event.

### 4.4 Safety

| Situation | Rule |
|---|---|
| You press Run | One confirmation that lists the writing steps (built for the command line in PR 7). It counts only for the version of the flow that was shown |
| Runs by itself (schedule, file, event) | Reading steps run. Writing steps **wait for approval** |
| A flow file changed since you last approved it | Ask again. This matters once project files are shared through git |
| Claude in a flow | It answers only. It gets no tools and can't approve a step |
| Log text sent to Claude | Treated as data, with the connector's redaction rules |

The Claude review in `internal/review` already runs Claude with no tools, in an empty folder. Reuse that for `claude.ask`.

**No webhooks from outside.** devdeck listens on `127.0.0.1` only. Poll GitHub for new tags or PRs instead.

### 4.5 The builder

- Build it on xyflow, which the project canvas already uses, with the same node look.
- **The YAML stays the source.** Moving a node must not lose comments; the workspace editor has already solved this.
- A side panel built from each action's inputs, not a hand-made form per action.
- During a run, the same canvas lights up step by step. Click a step for its output.
- "Describe a flow" (Claude drafts the YAML, the validator checks it, you review it) comes last.

Ship the run view **before** the drag-and-drop editor. It is useful sooner and much smaller.

## 5. UI

### 5.1 Fix these before adding a library

1. **Label the project icons.** Nine icons sit in the top bar, and their names appear only on hover. Show the label on the active one, and on all when there is room.
2. **Always show Run.** With no run mode, it reads "Set up how it runs" and opens the Run tab (PR 1). From PR 4 it opens the form from §3.3.
3. **Put the button in the empty state.** "No stacks yet · add one" on the Run tab should hold the Add button itself.
4. **Say what happens next** after each setup step.
5. **Offer a simple view** for new users: Projects, Logs and Health first, the rest under More.

### 5.2 The seven libraries

| Library | Verdict | Use for |
|---|---|---|
| [Kibo UI](https://www.kibo-ui.com/) | **Parts** | Dropzone for importing files. Kanban for Features only if cards are read-only, since their state comes from git and PRs |
| [Bklit](https://bklit.com/) | **Maybe** | Gauge on Overview, run timings. Recharts is used in only two files, so replace it or skip Bklit; don't keep both |
| [assistant-ui](https://www.assistant-ui.com/) | **Not yet** | See below |
| [Fancy Components](https://www.fancycomponents.dev/docs/introduction) | **Website only** | Text effects on the marketing page. The app has its own title effect |
| [ElevenLabs UI](https://ui.elevenlabs.io/) | **Skip** | Its orb would compete with devdeck's own. Look again if voice is ever added |
| [mapcn](https://www.mapcn.dev/) | **Skip** | A map of hosts looks good but answers no question |
| [Trophy UI](https://ui.trophy.so/) | **Skip** | Streaks and leaderboards don't suit a work tool |

**On assistant-ui:** it is the strongest of the seven, but the switchboard plan decided against Claude chat inside devdeck, in favour of opening the right Claude session. Follow that first: an **"Ask Claude" button** on errors and failed steps, which opens a session with the details filled in. Add a chat panel only if that decision changes.

Before copying any component:

- Restyle it to the tokens: square, no borders, one accent.
- Check its license in its repo. Bklit and Trophy say MIT on their sites; the others don't name one on the pages checked.
- Keep it working with Effects off and in light themes.
- Leave the launch intro, orb and logo alone.

## 6. Housekeeping

- **Add a LICENSE.** Done in PR 6: MIT.
- **Update the README:** what works today, one recording, then install. Done in PR 6, except the recording.
- **Sign the installer** when possible. The Windows warning is a new user's first impression.
- **Turn `teammate-setup.md` into the app's flow.** Each manual step in it is a feature request.

## 7. Order of work

Small PRs, about ten files or fewer. Each is useful alone.

| # | PR | Size | Done when |
|---|---|---|---|
| 1 | Accept a single repo in New project (root is its parent folder); always show Run, which opens the Run tab when there is no stack; Add button in the empty state | S | Picking one repo works, and a project with no stack leads to "Add stack" in one click |
| 2 | `internal/detect` with table tests, no UI | M | Correct suggestions for Node, Go, Python, compose and monorepo samples |
| 3 | "What devdeck found" form in New project, writing `workspace.yaml` and `stacks/` | M | A new project starts with no YAML |
| 4 | The same form for "Add stack" | S | YAML is the second tab |
| 5 | Health without a project; fix actions | M | A missing tool is installed from a button |
| 6 | Runnable demo, wording, README, LICENSE | S | A new user sees a running stack in under a minute |
| 7 | Flow engine: `run` steps, manual runs, SQLite history, API and CLI | L (split) | `pre-pr-check` runs on three repos |
| 8 | Runs page and live run view | M | A failed step's output is two clicks away |
| 9 | Approvals, retries, re-run from failed step | M | A failed run continues without repeating good steps |
| 10 | Triggers: schedule, file, crash | M | A crash starts a flow, and its restart waits for you |
| 11 | Actions: logs, stack, git, docker, `claude.ask`, notify | M | Starter flows 1 to 4 work |
| 12 | Drag-and-drop builder | L (split) | A flow can be made without YAML, and comments survive |

**Stop after PR 6 and test it.** Give the installer to someone who has never seen devdeck, watch without helping, and write down every place they stop. That list outranks PRs 7 to 12.

Machine setup (clone every repo, env files) is a separate plan. Its first PR fits after PR 6.

## 8. Not now

- Hundreds of integrations, or a plugin marketplace
- Hosted or multi-user devdeck
- DevDeck OS: easy setup is needed there too, so this work isn't wasted
- Chat, voice, maps and gamification

## 9. How to tell it worked

| Measure | Target |
|---|---|
| Installer to own app running | under 5 minutes |
| YAML seen on the way | none |
| Terminal opened on the way | never |
| Services detected correctly, on ten real repos of different kinds | 8 of 10 |
| Your own use of Flows | one flow used every working day |

## 10. Questions for you

1. **Who is this for first:** you, your teammates, or the public? This plan assumes teammates, then the public.
2. **Should unattended flows ever write without asking?** Suggested: no in the first version.
3. **Should new projects be written as `project.yaml`** straight away? Suggested: **not yet**; keep `workspace.yaml` and `stacks/` for PR 3 and switch in a PR of its own. Checked: creating a project only checks and writes `workspace.yaml`, the check endpoint the form uses doesn't accept `project.yaml`, and a run mode written inside `project.yaml` can't be edited from the app. Run modes kept in `stacks/` load the same under either file, so nothing PR 3 writes there is wasted.
4. **Is Windows the only target for now?** The fix actions above assume winget.
5. **Which license?** Answered: MIT.
