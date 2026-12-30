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

Left for PR 3:

- `env_file`: a `.env` that exists is not put in the suggestion yet. Vite and Next read their own, and giving
  it to them twice can override `.env.local`, so the form should decide per kind.
- Two repos in one project can suggest the same port. The stack check already reports that.
- Python packages in a `.venv` are not found by plain `python` (`uv` and Poetry repos are fine).
- A Vite app with no port in its config gets none, though Vite's usual one is 5173. The form could offer it.
