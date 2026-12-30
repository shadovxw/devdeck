# Flows: run the same checks in every repo

A **flow** is a list of commands that devdeck runs in your repos, in the right order. For example: look for secrets, lint and test every repo before you open a pull request.

> Flows run from the command line for now. A page for them comes next.

## Write a flow

A flow is a file in your project's folder: `%AppData%\devdeck\workspaces\<project>\flows\<name>.yaml`.

```yaml
version: 1
name: pre-pr-check
description: Look for secrets, lint and run the tests before opening a pull request.
for_each: repo
steps:
  - id: secrets
    run: gitleaks dir . --no-banner --redact
    writes: false
  - id: go-vet
    run: go vet ./...
    if_exists: go.mod
    writes: false
  - id: go-test
    run: go test ./...
    if_exists: go.mod
    needs: [go-vet]
    writes: false
  - id: web-test
    run: npm run test --if-present
    if_exists: package.json
    writes: false
```

| Field | What it does |
|---|---|
| `for_each: repo` | Runs the whole flow in every repo of the project. Without it, each step names its `repo` |
| `run` | The command. There is no shell, so no pipes, `&&` or variables: put those in a script and run that |
| `needs` | Steps that must pass first. The others run at the same time, two at most |
| `if_exists` | Skips the step in a repo without this file, such as `go.mod` |
| `writes: false` | The step only looks. devdeck asks before it runs a flow with any other step |
| `timeout` | How long the step may take, such as `90s`. 10 minutes when left out |
| `on_failure` | A second list of steps, beside `steps`, for when one failed |

A failed step holds back only the steps that need it, so one run shows everything that is wrong.

`devdeck workspace check <project>` checks the file. `uses`, `approval`, `gate` and `retries` are in the format but can't run yet: devdeck says so and doesn't start the flow.

## Run it

devdeck has to be open.

```bash
devdeck flow list
devdeck flow run pre-pr-check
devdeck flow run pre-pr-check --repo demo-api
```

The command waits for the flow and ends with code 1 when a step failed, so a script can use it. Ctrl+C stops the waiting, not the flow.

```bash
devdeck flow runs
devdeck flow show <run>
devdeck flow cancel <run>
```

`show` prints the output of the steps that failed, and of every step with `--all`.

## What is kept

The last 50 runs of each flow, with the last 64 KB of each step's output, in devdeck's own database. Secret values that devdeck recognises are masked before they are stored.

A run that was going when devdeck closed is marked as interrupted. devdeck never starts it again by itself.
