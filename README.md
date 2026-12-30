# devdeck

devdeck runs your projects on your own computer and shows what they do. One click starts every service of a project in the right order. Their logs, repositories, databases, Docker images and remote hosts are in one place, and the code stays in VS Code.

It is local only: it listens on `127.0.0.1`, needs no account, and keeps passwords and tokens in your system's keychain.

## Install (Windows)

Download `devdeck-setup-<version>.exe` from the [Releases page](https://github.com/shadovxw/devdeck/releases/latest) and run it. It installs for your user only (no administrator needed) and updates an existing install in place; your data stays in `%AppData%\devdeck`.

The installer is not code-signed yet, so Windows SmartScreen may say "Windows protected your PC": choose **More info**, then **Run anyway**. Check the download against the SHA-256 in the release notes with `certutil -hashfile devdeck-setup-<version>.exe SHA256`.

## Try it

1. Open **Projects** and press **Try the demo**. A small shop with a page, an API and a worker starts. It is built into devdeck, so it needs no Docker and no other tool.
2. Open http://127.0.0.1:8310, place an order, and follow it in **Logs**.
3. Then press **New project** and pick your own folder: one repo, or a folder that holds several. devdeck looks at how each one runs and fills in the form.

## What works today

- **Projects:** finds Go, Node and Python services and Docker Compose files, their ports and start order, and saves them as plain YAML files that you can edit.
- **Run:** starts, stops and restarts services, waits until each one is ready, and builds Go services.
- **Logs:** live and stored, with search, filters and grouped errors. Known secret values are masked.
- **Flows:** the same checks in every repo with one command, such as lint and tests before a pull request.
- **Health:** checks the tools, repositories, ports and settings a project needs, and fixes some of them after asking.
- **Repositories:** the state of each repo, with several GitHub accounts side by side.
- **Docker:** builds and pushes images with several Docker Hub accounts.
- **Remote hosts:** containers, logs and image tags of a host, through an AWS SSM tunnel.
- **Databases:** finds the databases a project uses and says whether each one answers.
- **Claude Code:** a read-only connector, so Claude can see what runs and what went wrong.

The installer and the desktop window are for Windows. The server is also tested on Linux.

## Guides

They are in the app too, under **Docs**.

| What | Where |
|---|---|
| Set devdeck up on your computer | [`docs/teammate-setup.md`](docs/teammate-setup.md) |
| Edit a project's file | [`docs/workspace-editor.md`](docs/workspace-editor.md) |
| Run the same checks in every repo | [`docs/flows.md`](docs/flows.md) |
| Connect Claude Code in one paste, and what it can read | [`docs/claude-quickstart.md`](docs/claude-quickstart.md), [`docs/claude-connector.md`](docs/claude-connector.md) |
| Build and push Docker images | [`docs/docker-builds.md`](docs/docker-builds.md) |
| Change image tags on a remote host, with roll back | [`docs/remote-versions.md`](docs/remote-versions.md) |
| From a tag to a running container | [`docs/release-flow.md`](docs/release-flow.md) |
| Plans and pull requests as features | [`docs/features.md`](docs/features.md) |
| Themes | [`docs/appearance.md`](docs/appearance.md) |
| Updates | [`docs/updates.md`](docs/updates.md) |

## Run it from source

You need Go 1.26 and Node 22. Start the server:

```powershell
$env:DEVDECK_EXTRA_ORIGINS = "http://127.0.0.1:5174"
go run ./cmd/devdeck serve
```

and, in a second terminal, the web app:

```powershell
cd web
npm ci
npm run dev
```

Then open http://127.0.0.1:5174. On Linux, set the variable with `export`. With [mise](https://mise.jdx.dev), `mise install` and `mise run dev` do both, and `mise run check` runs the linters, the tests and the secret scan.

It is written in Go (Echo, SQLite) and React (Vite, TypeScript, Tailwind), with Wails for the desktop window. Pages that aren't built yet are marked in the app. What is planned, and why, is in [`dev-plans/`](dev-plans/).

## License

[MIT](LICENSE)
