# Set up a machine from a workspace (clone, branch, envs)

> Status: **planned (2026-11-29)** · builds plan §8 item 4.4.3 ("Clone workspace onto a new PC") and the clone/connections steps of 12.5 (first-run wizard).
> Related: [`2026-10-22-git-accounts`](../2026-10-22-git-accounts/plan.md) (connections, credential helper, `gitx.Clone`), [`06-workspace-config.md`](../06-workspace-config.md), [`05-storage-and-secrets.md`](../05-storage-and-secrets.md), [`07-doctor.md`](../07-doctor.md).

## 1. The job

On a new laptop, or for a new team member: take one workspace and get every repo cloned, on the right branch, with the right git account and identity, with its env files in place, and with Doctor green. That should be **one preview and one confirm**, not a page of notes.

Nothing about the repos is hard-coded. Everything comes from the workspace YAML, and the workspace lives in its own private git repo (plan §13 question 2).

Updating a value must be just as easy. When a teammate changes a secret, everyone else gets it with one "Sync envs" and never sees a `.env` sent through chat.

## 2. What exists already

| Piece | Where | Reused for |
|---|---|---|
| `repos[]` with `remote`, `path`, `default_branch`, `connection` | `workspace/types.go` | the clone list |
| `gitx.Clone(remote, dir, conn)`: https github.com only, writes per-repo identity | `gitx/ops.go` | each clone |
| `gh` accounts, account rules, credential helper with preview and undo | `gitx/gh.go`, `setup.go` | sign-in before cloning |
| Doctor: tools, ports, `.env` present (suggests copying `.env.example`) | `doctor/checks.go` | the checks before and after |
| Keyring `secrets.Store` with a masked `Value` | `secrets/` | the age private key (SOPS), or an OpenBao token |
| Workspace scripts | `scripts/` | per-repo install (`npm ci`, `go mod download`, ...) |

What's missing is the step that runs all of these in order for a whole workspace, plus everything to do with env files.

## 3. Decisions

1. **The workspace repo is the single source.** A machine starts from a git URL to the private workspaces repo (`devdeck workspace get <url>`, or the wizard). devdeck clones it into the workspaces dir. Pulling it later brings in new repos, branches and env-source settings.
2. **Setup is a plan, then apply** (the same pattern as the git setup): `Preview` lists every step and the command it runs, `Apply` runs them after one confirmation. It is **idempotent**. A repo that is already cloned is skipped and only reported. A repo with local changes is never switched, reset or overwritten.
3. **Branch to land on:** `repo.branch` → `setup.branch` → `default_branch` → the remote's HEAD. If the branch doesn't exist on the remote, the repo stays on the default branch and gets a warning. That isn't a failure.
4. **Order:** preflight (Doctor tools + `gh` accounts every rule needs) → credential helper (existing setup, needs its own confirm if it isn't applied yet) → clone (3 at a time) → switch branch (`git switch <b>`, which tracks `origin/<b>`) → identity → env files → install scripts (opt-in) → Doctor again. Any step that fails stops that repo only. The end result is a table: repo, branch, envs, state.
5. **Open source only.** Every tool this feature calls or recommends is open source and can run without a paid or closed service: git, `gh`, SOPS, age, OpenBao, Infisical's open-source edition. Closed managers (Doppler, 1Password, cloud secret stores) are not built in.
6. **devdeck is not the team's secret store.** Values live in an open-source secret store (§4). The YAML only says *where* each env comes from, never what's in it. devdeck is the client that pulls values down on this machine.
7. **Env sources are connections** (`connections[]` with `type` + `settings`, no secret in them). Sign-in goes through the provider's own CLI, the same way `gh` works: devdeck stores no provider token where the CLI can keep its own.
8. **Two ways to deliver envs to a repo:**
   - **file**: write `<repo>/<file>` (for VS Code, tests and tools that read `.env`). Before writing, devdeck checks that the file is git-ignored (`git check-ignore`) and refuses if it isn't. It writes with owner-only permissions and keeps no plain copy anywhere else.
   - **inject**: no file. The supervisor gets the values at stack start and passes them as process environment (`Service.EnvFrom`). This is preferred where the service supports it, because nothing sits on disk.
9. **Names only, everywhere.** UI, logs, events, MCP and Claude see key names, counts and "changed / added / removed", never values. Sync shows a diff of key names and asks before overwriting. The old file is kept as `<file>.before-sync`, which is git-ignored and replaced on the next sync.
10. **`.env.example` is the contract.** Doctor warns, by name, about keys that are in the example and missing from the env, and about keys that are in the env and missing from the example. An `example` source (copy the example, then ask for each empty value in a masked form) always works, even with no secret store.
11. **Updating values happens at the source.** With SOPS, that means `devdeck env edit` (decrypt into an editor, re-encrypt on save) in the workspaces repo, followed by a normal commit and PR. Teammates get the change with `git pull` + `devdeck env sync`. With OpenBao or Infisical, values change in that store. Pushing a plain local `.env` back is left out because it's easy to leak or clobber. devdeck shows "source has newer values" when the source can report a version (the git commit for SOPS, the KV version for OpenBao).

## 4. Providers (env sources), all open source

One small interface, `Export(ctx, conn, ref) (map[string]secrets.Value, error)` plus `Version(...)` where the source can tell. Each provider is a thin wrapper around a CLI or API, tested with canned output the way `gh` is.

| `type` | License | Runs | Who can read | Notes |
|---|---|---|---|---|
| `example` | none | nothing | the person typing | copy the example and fill in values by hand; the baseline |
| `sops` | SOPS (MPL-2.0) + age (BSD-3) | `sops -d --output-type dotenv <file>` | everyone whose age public key is a recipient in `.sops.yaml` | **first to build.** No server: encrypted `envs/<repo>.env` files sit in the private workspaces repo, so changes travel with git. The age private key goes in the OS keyring, or `~/.config/sops/age/keys.txt` if the person prefers |
| `openbao` | OpenBao (MPL-2.0, Linux Foundation) | KV v2 read via the existing plugin | per-person policies, audit log | **second.** For a team that wants a server: per-person access, versions and audit. Self-hosted (the homelab, or a team box) |
| `infisical` | Infisical open-source edition (MIT; its `ee/` folder is under a separate license and is not needed) | `infisical export --format=dotenv ...` | per-project roles | optional. Self-hosted only, open-source features only |

**Team members with SOPS** (devdeck actions, each previewed and confirmed):
- *Add member*: they run `devdeck env key` to create an age key (private part in their keyring) and send the **public** key. Someone with access adds it to `.sops.yaml` and runs `sops updatekeys` on every env file, then commits and opens a PR.
- *Remove member*: drop their key, run `updatekeys`, **and rotate the values they could read**. Re-encrypting does not take back what they already saw, so devdeck lists the files and keys to rotate.
- *New laptop, same person*: copy the age key over from the old keyring with `devdeck env key export`, or treat the laptop as a new member and retire the old key.

## 5. YAML (sketch, schema change)

```yaml
setup:
  branch: dev                 # where repos land after cloning
  install: [deps]             # workspace script ids run in each repo after clone (opt-in)

connections:
  - id: team-secrets
    type: sops
    settings: { dir: envs }          # inside the workspaces repo; recipients in envs/.sops.yaml
  # - id: team-vault
  #   type: openbao
  #   settings: { address: http://127.0.0.1:8200, mount: secret }

repos:
  - id: api
    path: api
    remote: github.com/acme/shop-api
    # branch: main            # per-repo override of setup.branch
    env:
      - file: .env            # omit `file` to inject only
        example: .env.example
        source: team-secrets
        path: api.env         # file in envs/ (sops) or KV path (openbao)
```

Stack services gain `env_from: <repo>:<file>` so the supervisor injects the same values the file would have.

Validation (meaning pass): `source` names a connection of an env-source type, `file` is inside the repo, the example file exists once the repo is cloned, and no values appear in `settings` (the existing secret-looking check).

## 6. Surfaces

- **CLI**: `devdeck workspace get <git-url>` · `devdeck setup <workspace> [--dry-run] [--only api,web] [--no-envs]` · `devdeck env sync <workspace> [--repo api]` · `devdeck env status` · `devdeck env edit <ws> <repo>` · `devdeck env key [export|import]` · `devdeck env members [add|remove]`.
- **API**: `POST /api/v1/workspaces/:ws/setup/preview`, `POST .../setup/apply` (streams progress on the event bus), `GET .../env/status`, `POST .../env/sync` (preview, then apply).
- **UI**: on the workspace card, a "Set up on this machine" drawer with the step list, the commands and one confirm, followed by live progress per repo. An **Envs** tab on the project lists each repo's env files with state (ok / missing / drift / newer at source) and names only, plus a Sync button. The wizard (12.5) uses the same drawer.
- **Doctor**: new checks for a missing `sops` or `age`, no age key in the keyring, an env file this person's key can't decrypt, example/env key drift, a `.env` that isn't git-ignored, and a repo not on its setup branch (info only).

## 7. Steps

| PR | What | Size |
|---|---|---|
| A | `setup` + `repo.branch` in schema and types; `workspace get`; setup preview/apply (preflight, clone, switch, identity, scripts); CLI + API + drawer | M |
| B | env model (`repo.env`, connection types), `example` provider, file writer (ignore check, perms, `.before-sync`), key-name diff, Envs tab, Doctor drift checks | M |
| C | `sops` provider: age key in the keyring, `env edit`, members add/remove with a rotate list; supervisor `env_from` injection | M |
| D | `openbao` provider (reuses the plugin), then `infisical` if wanted; "newer at source" | S each |

## 8. Tests

- Table tests: branch resolution, step planning for existing / dirty / missing repos, key-name diff, the ignore check.
- Git runs against temporary bare repos (`file://`), using an HTTPS-only override that exists only in tests, with `GIT_CONFIG_GLOBAL` pointing at a temp file. Provider CLIs are replaced by canned scripts. Fixtures use `acme` names and obviously fake values like `DEMO_VALUE`, nothing key-shaped (gitleaks).

## 9. Done when

On a clean machine with devdeck and `gh` installed: `devdeck workspace get <url>` then `devdeck setup <ws>` leaves every repo cloned and on `dev`, with the right identity, its `.env` decrypted from the workspaces repo and git-ignored, and Doctor green. Running setup a second time changes nothing. After a teammate edits a value and their PR merges, `git pull` + `devdeck env sync` shows that key's name as changed and updates the file after one confirm. No value ever appears in logs, the UI, events or MCP output.

## 10. Open questions

1. Is SOPS + age in the workspaces repo enough for the team, or does it need a server (OpenBao) from the start?
2. If `dev` is missing on a repo: stay on the default branch (current choice), or create `dev` locally?
3. SSH remotes are still out of scope (HTTPS only, as in the git-accounts plan). OK?
4. Should install scripts run by default on a fresh clone, or always be opt-in?
