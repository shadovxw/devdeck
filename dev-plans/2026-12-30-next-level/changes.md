# Changes: next level

## PR 1: a single repo, and Run that always shows

- **Scan** (`internal/workspace/scan.go`): picking a folder that is itself a repo gives a draft with
  that one repo, instead of an error. The root is the folder around it, so devdeck's
  `.code-workspace` file stays out of the repo (plan §3.3). Repos inside the picked one are not
  listed. A repo that is a whole drive is still refused, since nothing is around it.
- **Home folder as the root** (`web/src/lib/new-project.ts`): a repo directly in the home folder has
  the root `~`. The scan writes it quoted, because a bare `~` means "nothing" in YAML; the form now
  reads and writes the quotes. Scanning the home folder itself had the same bug.
- **Run** (`ProjectDock.tsx`): with no stack the icon stays, reads "Set up how it runs" and is a tab
  that opens the Run tab. With a stack it is the Run button, as before.
- **Empty state** (`ProjectRun.tsx`): "No stacks yet" holds the Add button, and the row above it is
  hidden until there is a stack, so there is one button and not two. An example with no stacks says
  so and offers nothing.

Not in this PR: detection, and any change to the YAML editor.

## PR 2: detect how a repo runs (no UI)

- **`internal/detect`** (new): `detect.Repo(id, dir)` returns suggested services, compose files, files to
  make first (`.env` from `.env.example`), and notes on what it saw but left out. Nothing calls it yet;
  PR 3 does.
  - Each command and port names the file it came from. A port that isn't known is 0, for the form to ask.
  - It reads through `os.Root`, so a link that leads out of the repo isn't followed. A real `.env` is only
    checked for being there, never opened. Go files are parsed, not built.
  - **Go:** a repo with several programs gets a service each and no port, since whose port it is can't be told.
  - **Python:** the suggested command sets the port, so it is always known (8000 for Django and FastAPI, 5000
    for Flask, unless the repo names one).
  - **Monorepo:** the top `package.json` script is left out when it only starts the apps already listed.
  - **Compose:** only databases and queues are started. The rest is listed as left out.
  - The ready check is `localhost:<port>`, not `127.0.0.1`: Vite may listen on `::1` alone.
- **`databases.ParseCompose`**: `FromComposeFile` for text already read. **`workspace.SanitizeID`** and
  **`UniqueID`** are now exported. No change in what they do.

## PR 3: "What devdeck found" in New project

- **The form** (`FoundServices.tsx`, `lib/found.ts`): under each repo, a row per service with on/off, command
  and port, and the file each came from. Databases and queues from a compose file are ticked, the rest of
  that file is listed unticked. What is ticked is saved as the run mode `dev`, so Run works at once.
  - A port nobody named is left empty. For Vite the form offers 5173 as a button; it isn't filled in, since
    no file says so.
  - A new port also changes a command that names the old one (`runserver 8000`).
  - Ids are made unique across repos. Two services on one port: if devdeck picked the port, the second moves
    up by one; if the repos name it, the second starts unticked and says why.
- **Scan** (`POST /workspaces/scan`) also returns `found`, what `detect.Repo` says about each repo.
- **Create** (`POST /workspaces`) takes an optional `stack`. Both files are checked first, and both are saved
  or neither is, so a failed create doesn't use up the name.
- **Detection:** `env_file: .env` is suggested for Go and Python when `.env` or `.env.example` is there. Node
  tools read `.env` themselves. Python uses the repo's own `.venv` or `venv` when there is one.
- **A missing `.env`** is a line in the form saying what to copy. devdeck doesn't make the file. Run refuses to
  start until it is there, and Health says the same.
- **Checking a stack that isn't saved** no longer warns that its name doesn't match "stack": it is saved under
  its own name. This was listed for PR 4, but the new form would have shown it.

- **A refused start** from the Run button says why (`StartRefused.tsx`): the pop-up names up to two problems
  with what to do about each, and opens Health for that run mode. It used to say only "1 problem found",
  though the answer already held the details, which the Run tab shows.

Tried in the browser with throwaway repos, through to Run: Go with a `.env`, a Node server that listens on
`::1` only, and two Python apps that both wanted 8000, one with a `.venv`. A compose file was checked but its
containers were not started.

Not in this PR: the same form for Add stack (PR 4), and fix buttons (PR 5).

## PR 4: the same form for Add stack

- **Add stack** (`StackEditor.tsx`, `project/StackForm.tsx`) opens on the form from PR 3, for the project's own
  repos, with a name (`dev`, or `dev-2` when that is taken). **YAML** is the second tab, with the upload button.
  - The YAML tab shows what the form makes, until the text is changed by hand or uploaded. From then on that
    text is what is saved. The Form tab says so, and offers to discard it and use the form.
  - When nothing was found, the form points to the YAML tab, which starts from the old template.
  - Editing a stack is still YAML only.
- **`GET /workspaces/:id/found`** (new, only reads): what `detect.Repo` says about each repo of a saved project.
  A repo whose folder isn't there is listed and says so, in the scan's answer too.
- **Order of stacks:** sorted by name without `.yaml`, so `dev` comes before `dev-2`. Run starts the first
  stack unless one was picked, so adding `dev-2` would have changed what Run starts.

The false warning about "my-stack" and the file name, planned for this PR, was fixed in PR 3.

Tried in the browser: a second stack made with the form, saved and run.

## PR 5: fix buttons in Health, and Health without a project

- **`Check.Action`** (`internal/doctor/fix.go`): a failed check may offer a fix, with what it will do, the exact
  command and the values to ask for. The text to copy stays beside it.
- **`POST /doctor/fix`** takes the check's id and those values, never a command or a path. The check is run again
  first, so an old page can't fix something that is fine by now. It needs `confirm: true`, runs each fix once
  at a time, and goes on when the page is closed. The Claude connector can't call it.
- **Create `.env`** (`envfile.go`) copies the example and asks, masked, for the keys it leaves empty. It never
  writes over a file and can't leave the repo. Values aren't logged or sent back. It warns when git doesn't
  ignore the file.
- **Install a tool** (`install.go`): only the package id is taken from the manifest; devdeck builds the winget
  command. An installer changes the PATH of new programs only, so devdeck re-reads it from Windows
  afterwards. Without that the tool stayed "not found" until devdeck was restarted.
- **Clone, git name and email, AWS sign-in, Claude Code** use the code that was there. Only github.com is cloned,
  as on the Git page. A sample project offers no clone or sign-in. Connecting Claude Code is refused when
  devdeck was started with `go run`, whose program is deleted afterwards.
- **No project** (`GET /doctor` without a workspace): git, Docker, `gh` and the git name and email. Only git is a
  failure there; the others are warnings, since not every project needs them.
- **The page** (`doctor/FixButton.tsx`): a fix with values keeps its pop-up open until it has worked, so nothing
  typed is lost. The others can take minutes, so the pop-up closes and the button shows "Working…".
- **`ConfirmDialog`** can hold fields, and a long path in it now wraps instead of running out of the box.

Tried in the browser: a `.env` made from its example, and `gh` "installed" with a stand-in for winget, after which
the check passed without a restart. Not run for real: winget itself, a clone, the AWS sign-in, setting the git
name and email, and connecting Claude Code. Tests cover what each of these is asked to do.

## PR 6: a demo that runs, one word for each idea, README and licence

- **Try the demo** (`internal/demo`, `POST /workspaces/demo`, `workspaces/TryDemo.tsx`), on the empty Projects page
  and in New project: one click makes the project `devdeck-demo`, starts it and opens it.
  - Its three services (a page on 8310, an API on 8311, a worker) are devdeck itself: `devdeck demo-service <name>`.
    So it needs no Docker, no Node and no account. They listen on `127.0.0.1` only and keep orders in memory.
  - A `command` service whose first word is `devdeck` now runs the devdeck that is open, which may not be on the
    PATH.
  - It is a normal project of the user's own: it can be changed, and deleted. Asking again opens the one that is
    there. When a port is taken, the project still opens and a message says which check failed.
- **`local_only: true`** on a repo (a folder that isn't meant to be a git repository) was only known to the file
  check. Health no longer warns about such a folder, and the Repositories page leaves it out.
- **Words:** on screen and in the server's messages it is now project, run mode and Health, not workspace, stack and
  Doctor. Unchanged: file names, addresses, API paths, terminal commands, MCP tool names, "VS Code workspace", and the
  compose stacks of a remote host, which is Docker's own word.
- **README** says what works today, how to install, and how to try the demo. **LICENSE:** MIT.

Tried in the browser with no projects: all three services were ready about half a second after the click. An order went
through them, and a wanted error showed up in Logs.

Still to do: the recording for the README.

## PR 7a: `run` steps in a flow file

Step 7 of the plan is split into four PRs: the format, the engine, the API with the commands, and script runs in the
same history.

- **A step has `run` (a command in a repo, without a shell) or `uses`.** It names its `repo`, unless the flow runs in
  every repo (`for_each: repo`).
- **`writes: false`** says a step only looks. Every other step counts as one that may change something.
- **`on_failure:`** steps to run when a step failed. With `for_each: repo` they run in the repo where it failed.
- **`if_exists: go.mod`** (not in the plan) skips a step in a repo without that file. Without it, one flow couldn't
  check a Go repo and a Node repo, which is what `pre-pr-check` is for.
- The check covers these, unknown repos, and commands that would need a shell. The sample `pre-pr-check` uses
  commands now, since no plugin has actions.
- Also: the reword of PR 6 had skipped a word before a full stop in the server's messages.

## PR 7b: the flow engine and its history

- **`internal/flow`** runs a flow's steps by `needs`, at the same time where they can. At most two steps run at a
  time over all flows, as for review tools, since the project often runs on the same computer.
- **A failed step holds back only the steps that need it**, so one run shows everything that is wrong.
- Each step has a timeout (10 minutes unless the file says), and its output can be read while it runs. Cancelling
  kills its processes.
- **`flow_runs` and `flow_steps`** in SQLite. The last 50 runs of each flow are kept, and the last 64 KB of each
  step's output. Secrets are masked before anything is stored, with the rules of the service logs.
- **Interrupted runs:** closing devdeck stops its runs and marks them. Ones left open by a crash are marked at the
  next start, once the address is taken, so a second devdeck can't close the first one's runs. None is resumed.
- **Not yet:** a flow with an action, an approval, a gate or retries is refused with the reason, instead of running
  without it. Those are PRs 9 and 11.

## PR 7c: the API, the commands and the guide

- **API** (`internal/api/flows.go`): the flows of a project, run one, the runs, a step's output (while it runs too),
  cancel. Claude's connector can't reach any of it.
- **`devdeck flow list | run | runs | show | cancel`**. `run` waits, prints the end of a failed step's output and
  ends with code 1, so a script can use it. `--repo` limits a `for_each: repo` flow to some repos.
- **One question before a flow that writes**, listing those steps and their commands. The yes is for the version that
  was shown: when the file changed in between, devdeck asks to look again.
- **Guide:** `docs/flows.md`, in the app under Docs. The README names flows.

Tried with a real server on three throwaway repos (two Go, one Node): `pre-pr-check` passes on all three, and shows a
broken test's output. Cancelling ended the real process. A run that was going when the server was killed came back
as interrupted. gitleaks isn't installed on this computer, so its step was only seen failing with that reason; the
passing run was without it.

## PR 7d: script runs in the same history

- **Script runs survive a restart.** They were kept in memory only. They are now in `flow_runs` and `flow_steps`
  (`internal/flow/scripts.go`), with a `kind` column so they never show up among the flows (migration `0006`). The
  last 50 of each script are kept. `internal/scripts` still runs them; it only got a place to save to.
- **A script cut short by devdeck closing** says "interrupted" in the Scripts tab and in `devdeck run`, with the step
  it was at.
- **Script output is masked now**, like a flow's, on screen and in the database. It wasn't masked before.
- If saving fails, the script still runs and stays visible until devdeck closes; the log says why.

Tried with a real server: one script finished, one was going when the server was killed. After the restart the first was
there with its output and the second was interrupted at its second step.
