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
