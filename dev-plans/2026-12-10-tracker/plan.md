# Tracker: port Focalboard into devdeck

A personal tracker inside devdeck for notes, plans, dev work and PRs, built by porting Focalboard's source code (the archived Mattermost project, downloaded to `Downloads/focalboard-main`).

## Decisions

- **devdeck becomes AGPL-3.0.** Add `LICENSE` (AGPL-3.0) at the root and keep Focalboard's copyright and NOTICE in `third_party/NOTICE-focalboard.txt`. Copied files keep their header; changed files say so.
- **Port first, change later.** Stage 1 (backend) and stage 2 (web app) bring Focalboard in with the same behaviour, API and data model. Only what must change to run inside devdeck changes. Neon UI is stage 3, new features stage 4.
- **No Mattermost/Focalboard branding** in the product (trademark). The feature is called **Tracker**.
- **Single user, local only.** devdeck listens on `127.0.0.1` with no login, so Focalboard's auth, teams and permissions collapse to one fixed local user and one team.

## What is in Focalboard's server (Go 1.21, ~190 files)

| Folder | What it is | Port? |
|---|---|---|
| `model/` | boards, blocks, cards, categories, properties, files, import/export | **Copy** |
| `app/` | business logic (boards, blocks, cards, categories, templates, import/export, files, onboarding) | **Copy**, drop sharing/compliance/statistics/teams/users beyond the local one |
| `api/` | REST handlers on gorilla/mux (`/api/v2/...`) | **Copy**, drop admin, auth, sharing, compliance, channels, members, subscriptions, statistics |
| `services/store/sqlstore/` | SQL store (squirrel) + 40 migrations | **Copy**, SQLite only |
| `ws/` | WebSocket server for live updates | **Copy** `server.go` and `adapter.go`; drop the plugin adapters |
| `app/templates.boardarchive` | built-in board templates | **Copy** |
| `services/permissions/localpermissions` | permission checks | Replace with "local user can do everything" |
| `services/auth`, `services/store/mattermostauthlayer`, `services/notify`, `webhook`, `telemetry`, `metrics`, `audit`, `scheduler` | multi-user, plugin, cloud and telemetry pieces | **Drop** (keep a no-op where `app` needs an interface) |
| `server/`, `main/`, `web/` | its own process and static file server | **Drop**: devdeck is the process |
| `client/`, `integrationtests/` | Go client and big integration tests | Drop for now; port the store tests |

## Where it goes in devdeck

```
internal/tracker/
  model/        from server/model
  app/          from server/app
  api/          from server/api, mounted on devdeck's Echo server
  store/        from services/store (interface) + sqlstore
    migrations/ the 40 Focalboard migrations, unchanged
  ws/           from server/ws
  permissions/  local always-allow
  tracker.go    wiring: New(cfg, logger, dataDir) → Service; Routes(e *echo.Echo); Close()
```

Go import path changes from `github.com/mattermost/focalboard/server/...` to `github.com/shadovxw/devdeck/internal/tracker/...`.

## Database

- **Its own SQLite file: `tracker.db`** in devdeck's data folder, next to `state.db`. Focalboard's schema and 40 migrations run unchanged, so its store code and data stay the same. Keeping it separate from `state.db` means devdeck's own migrations never collide with Focalboard's numbering.
- **Driver:** Focalboard uses `mattn/go-sqlite3` (needs CGO). Switch to devdeck's pure-Go `modernc.org/sqlite`, registered as driver name `sqlite3` so the store code is unchanged. Same pragmas as `state.db`: WAL, foreign keys, busy timeout.
- **Migrations:** Focalboard runs them with `mattermost/morph`. Keep morph if it builds without the Mattermost server module; otherwise replace it with a small runner that applies the same `.up.sql` files in order and records them in morph's table, so the schema is identical. Drop the Postgres/MySQL branches in the SQL templates.
- **Data model** (as Focalboard): `boards` (with `card_properties` JSON), `blocks` (cards, views, text, comments, images, checkboxes: one table with a `type` column and `fields` JSON), `categories` and `category_boards`, `file_info`, plus `*_history` tables for change history.
- **Attachments** are files under `data/tracker/files/`, as Focalboard's file store does.
- **Backup:** copy `tracker.db`; board export/import (`.boardarchive`) works as in Focalboard.

## Dependencies

- **Remove** `github.com/mattermost/mattermost/server/v8` (done: its few uses replaced by local code).
- **Keep** `github.com/mattermost/mattermost/server/public` (Apache-2.0) for now: `mlog` and model types are used in ~140 places. Its log output is forwarded to devdeck's zerolog. Replacing it is optional later work.
- **Keep** `Masterminds/squirrel` (query builder), `gorilla/websocket`, `pkg/errors`, `krolaw/zipstream` (import), `sergi/go-diff` if used.
- **Drop** `lib/pq`, `go-sqlite3`, `viper`, `rudderlabs/analytics-go`, `prometheus`, `oklog/run`, `mgdelacroix/foundation` (migration tests only).
- **Routing:** handlers stay on gorilla/mux and are mounted on devdeck's Echo server under `/api/tracker/v2/` with `echo.WrapHandler`, behind devdeck's Host/Origin check. The WebSocket goes on `/api/tracker/ws` with the same check.

## Local user

At start-up the service ensures one user (`local`) and one team (`0`, as Focalboard's single-user mode does), and every request runs as that user. Session and token code is removed.

## Steps

1. **Licence and notice.** Add AGPL `LICENSE`, `third_party/NOTICE-focalboard.txt`, a line in README.
2. **Copy** `model/`, `app/`, `api/`, `services/store/`, `ws/` into `internal/tracker/`, fix import paths, delete the dropped folders listed above.
3. **Make it build:** logging adapter, Mattermost helper copies, local permissions, no-op notify/webhook/telemetry/metrics/audit interfaces, Go 1.21 → 1.26 fixes.
4. **Database:** modernc driver as `sqlite3`, SQLite-only migrations, `tracker.db` in the data folder.
5. **Wire into devdeck:** create the service in `cmd/devdeck`, mount routes and WebSocket, close on shutdown, local user and team on first run, built-in templates loaded on first run.
6. **Tests:** port `sqlstore` and `app` tests that apply to SQLite and single user; run `go test ./internal/tracker/...`.
7. **Check by hand:** create a board from a template, add properties, cards, views, comments, a file; import and export an archive; restart and confirm data persists. Use curl against `/api/tracker/v2`.
8. **CI:** run gitleaks, semgrep, trivy and CodeQL on the new code; triage findings (old patterns, sample data in templates).
9. Keep `changes.md` current; write the phase note when done.

## Risks

- **Size:** a few hundred files arrive at once. Mitigation: drop whole folders first, then fix the build package by package.
- **Mattermost helpers:** some `model` types may be large. If one pulls in too much, copy only the fields used.
- **Template archive** may contain demo text with names or links; check it against the "keep the product generic" rule before committing.
- **Security scans** may flag old dependencies; update them where it does not change behaviour.

## Stage 2: web app

Port Focalboard's `webapp/src` into devdeck's `web/` so the tracker is a devdeck page at `/tracker`, with Focalboard's look and behaviour unchanged. Restyling is stage 3.

### What is there

- ~370 source files, 173 SCSS files, 265 Jest test files.
- React 17, Redux Toolkit + react-redux 7, react-router 5, react-intl, webpack, SCSS, draft-js (card text editor), react-dnd (board drag and drop), react-beautiful-dnd (sidebar drag), FullCalendar 5, Jest.
- devdeck's `web/` is React 19, react-router 8, Vite, Vitest, Tailwind.

### Where it goes

- `web/src/tracker/`: Focalboard's `src/` as is, with its folder layout, SCSS, svg, fonts and all its translations.
- One devdeck route, `/tracker/*`, renders the tracker's root component inside devdeck's shell, lazy-loaded so the rest of devdeck does not pay for it.
- The tracker's SCSS is scoped under a `.tracker` wrapper class so its global styles do not leak into devdeck's pages, and devdeck's Tailwind base does not change the tracker.

### Changes needed to run on React 19 (behaviour stays the same)

| Area | Change |
|---|---|
| React 17 → 19 | `ReactDOM.render` → `createRoot`; fix types (`children` no longer implicit in `React.FC`, `JSX` namespace). |
| react-redux 7 → 9 | Same hooks API; drop the old typings package. |
| react-router 5 | Kept as the tracker's own router inside devdeck's `/tracker/*` route (works on React 19, behaviour unchanged). Moving to devdeck's react-router 8 is stage 3. |
| react-beautiful-dnd | Swap for `@hello-pangea/dnd`, its maintained drop-in fork with React 19 support (same API; 3 sidebar files). |
| draft-js | Not maintained; it calls `findDOMNode`, removed in React 19. First try it as is under React 19; if it breaks, patch the few `findDOMNode` calls (patch-package) so the editor keeps working unchanged. Replacing the editor is a stage 4 option. |
| FullCalendar 5 → 6 | Same calendar; v6 supports React 18/19. |
| react-intl, react-dnd, react-select, emoji-mart | Bump to versions with React 19 peer support where needed. |
| webpack → Vite | Drop webpack configs; SCSS via Vite's `sass` support; svg/images as Vite assets. |
| Jest → Vitest | Tests run under devdeck's Vitest (mostly `jest.` → `vi.`); snapshots regenerated once and reviewed. |

### Wiring to the backend

- `octoClient` base URL → `/api/tracker`; WebSocket URL → `/api/tracker/ws`.
- Single-user mode: the client gets the token from a new `GET /api/tracker/token` endpoint (same-origin, guarded like the rest) and uses it for the WebSocket, as Focalboard's single-user build does.
- Login, register, change-password, sharing, telemetry, onboarding tour and cloud-limit screens are removed or hidden: devdeck has one local user.
- No Mattermost or Focalboard names or logos in the UI (trademark): product name "Tracker"; Mattermost-hosted links (help, docs) removed.

### Steps

1. **Copy and build:** copy `src/` into `web/src/tracker/`, add the dependencies, fix the build (types, imports, Vite assets) until `npm run build` passes. No behaviour changes.
2. **Router and entry:** `/tracker/*` route, entry component, scoped SCSS, token endpoint, API and WebSocket URLs. Single-user screens removed.
3. **React 19 fixes:** dnd swap, draft-js, FullCalendar 6; run it in the browser and fix what breaks.
4. **Check by hand in the browser:** boards, all four views, drag and drop, card editor, comments, templates, import/export, live updates across two tabs.
5. **Tests:** move the Jest tests to Vitest and get them passing.
6. `changes.md`, CI (lint, typecheck, scans).

### Risks

- **Size:** a few hundred files at once in a strict TypeScript project. Mitigation: the tracker folder may get its own looser `tsconfig` and ESLint overrides for stage 2, tightened later.
- **draft-js on React 19** is the biggest unknown; checked first in step 3.
- **SCSS clashes** with Tailwind and devdeck's tokens; the `.tracker` scope handles most.
- **Bundle size:** the tracker is lazy-loaded.

## Next stages

- **Stage 3, UI:** restyle the tracker to Neon.
- **Stage 4, features:** PR property with live GitHub status, relations, Gantt, recurring tasks, ECHO action-item import, devdeck features board.
