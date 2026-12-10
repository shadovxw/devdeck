# Tracker: changes

## Stage 1, backend port (2026-12-10)

**Licence**
- Root `LICENSE` (AGPL-3.0) removed for now while the owner talks to the Focalboard maintainers; devdeck's own licence is undecided. README keeps the Focalboard credit.
- Focalboard's original `LICENSE.txt` and `NOTICE.txt` are kept in `third_party/focalboard/`.

**Copied** from Focalboard's `server/` into `internal/tracker/`: `model`, `app`, `api`, `ws`, `auth`, `assets` (built-in templates), `utils`, `services/*`. Import paths changed to `github.com/shadovxw/devdeck/internal/tracker/...`. Behaviour, API and schema unchanged.

**Removed** (multi-user, plugin, cloud and analytics pieces):
- `ws/plugin_adapter*`, `services/store/mattermostauthlayer`, `services/permissions/mmpermissions`, `services/notify/plugindelivery`
- `api/channels.go`, `api/compliance.go`, `app/compliance.go` and their route registrations
- `services/telemetry` (devdeck sends no analytics)
- Focalboard's `server/`, `main/`, `web/`, `client/`, `integrationtests/` were never copied: devdeck is the process.

**Changed to run inside devdeck**
- `app/app.go`, `app/files.go`: `ReadCloseSeeker` is a local interface instead of Mattermost's filestore type.
- `model/notification.go`, `services/store/sqlstore/user.go`: small Mattermost server helpers replaced with standard ones (`time.UnixMilli`, `GetMillis`, a plain error).
- `services/store/sqlstore/sqlite.go`: the CGO `mattn/go-sqlite3` driver is replaced by devdeck's pure-Go `modernc.org/sqlite`, registered under the name `sqlite3`. Morph's SQLite migration driver already uses modernc's `sqlite` name.

**New files**
- `internal/tracker/tracker.go`: replaces Focalboard's server assembly. Single-user mode, `tracker.db` in the data folder (WAL, foreign keys, busy timeout), attachments under `tracker/files/`, API under `/api/tracker/api/v2/...` and WebSocket at `/api/tracker/ws`. A random single-user token is made at start and added to requests without one (devdeck has no login and listens on 127.0.0.1 only).
- `internal/tracker/files.go`: local-disk file storage, refusing paths that leave the files folder.
- `internal/tracker/logger.go`: forwards the Mattermost logger's records (info and up) into devdeck's zerolog with `component=tracker`.
- `internal/server/server.go`: builds the tracker after the API, mounts it on the same Echo server (so the Host/Origin guard covers it), closes it on shutdown.

**Plan changes**
- Kept the `github.com/mattermost/mattermost/server/public` module (Apache-2.0; logging and model types, used in ~140 places) instead of rewriting those call sites. Only the large `server/v8` module was removed. Replacing `mlog` can come later.
- Kept `mattermost/morph` for migrations: it builds without the Mattermost server and works with the pure-Go driver.
- Focalboard's tests and mocks are parked outside the repo for now: many depend on removed plugin pieces. Porting the SQLite store and app tests is the next backend task.

**Checked by hand** (test build on 127.0.0.1:7091, throwaway data folder): migrations run, local user and team created, built-in templates listed; board created from a template and renamed; card created; file uploaded to disk; board search; data still there after a restart; requests with a foreign Origin or Host get 403. `go test ./internal/server ./internal/store` passes.

## Stage 1, tests ported (2026-12-10)

- Focalboard's tests and mocks are back in the repo, 15 packages: `go test ./internal/tracker/...` runs 766 tests, 0 fail. The 13 skips are Focalboard's own (cloud card limits; data migrations that need a database at schema version 14).
- The store tests run against SQLite through the pure-Go driver.
- `services/filestoremock/` (new): testify mocks for file storage with the same names as Mattermost's `filestore/mocks`, so the app file tests run unchanged. `app.ReadCloseSeeker` is now a type alias so the mock satisfies the app's interface.
- `services/permissions/mmpermissions` is back, used only by the app tests' helper (it needs nothing from the Mattermost server).
- Removed: `ws/helpers_test.go` and `ws/mocks/mockpluginapi.go` (plugin adapter, already removed) and `services/store/sqlstore/migrationstests` (tests migrating inside a Mattermost server database).
- **Bug fixed, Windows:** `app/files.go` built storage paths with `filepath.Join`, so on Windows they had backslashes and were saved that way in `file_info`. They now use `path.Join` (forward slashes on every OS); `localFiles` converts them for the disk. The file tests' expected paths use forward slashes too.

**Open**
- CI scans (gitleaks, semgrep, trivy, CodeQL) on the new code.
- The web app needs the token for its WebSocket: add a small endpoint for it in stage 2.
