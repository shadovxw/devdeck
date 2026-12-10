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

## Stage 2, web app: steps 1–3 (2026-12-10)

**Copied** Focalboard's `webapp/src` into `web/src/tracker/` (369 files), with its translations (`i18n-data/`, all languages kept) and the images it imports (`static/`). Its Jest tests are parked outside the repo for step 5. Removed `components/blocksEditor/devmain.tsx` (a dev-only page).

**Packages** (`web/package.json`): Redux Toolkit 2 + react-redux 9, react-intl 12, react-router-dom 5 + history 4 (the tracker's own router), react-dnd 14 (the version Focalboard used; accepts React 19), `@hello-pangea/dnd` (maintained drop-in fork of react-beautiful-dnd, for the sidebar), draft-js 0.11.7 + draft-js plugins, FullCalendar 6, react-select 5, react-day-picker 7, emoji-mart 3, tippy, marked 4, moment, lodash, sass, and their types. Three old packages declare React ≤ 18 peers (react-dnd-scrolling, react-day-picker, emoji-mart): `overrides` in package.json lets each use devdeck's React, instead of turning peer checks off for the whole project.

**Changes to run on React 19 and Vite** (behaviour unchanged)
- `tsconfig.tracker.json`: the tracker is type-checked with Focalboard's own settings (strict, without devdeck's unused-code and import-syntax rules). `react-router` types point at v5 for it. The main `tsconfig.json` excludes `src/tracker`; `npm run build` and `npm run typecheck` run both. ESLint ignores `src/tracker` until stage 3.
- `types/jsx.d.ts`: maps the global `JSX` namespace (gone in React 19's types) to React's.
- 47 type-only re-exports marked `type` (Vite compiles each file alone and needs to know).
- ~16 callback parameters that React 17's types left implicitly `any` are now explicitly `any`; refs typed `RefObject<T | null>`; react-dnd connectors wrapped in ref callbacks.
- `injectIntl.tsx`: replaces `injectIntl`, removed from react-intl, for the two components that use it.
- `momentLocale.ts`: loads moment locales with `import.meta.glob` instead of webpack's `require`.
- `globalShim.ts`: draft-js reads Node's `global`, which webpack provided; without it the card editor crashed on first keystroke.
- FullCalendar 6 types imported from `@fullcalendar/core`; one telemetry import path fixed.
- `main.tsx` exports the root component instead of rendering into its own page.
- `styles/_typography.scss`: the global `h1`–`h3`/`.title` font rule is scoped to `.focalboard-body`, so devdeck's headings keep their font.
- `vite.config.ts`: Sass deprecation warnings for the old SCSS silenced (stage 3 rewrites it); `@tracker` alias.

**Wiring**
- `src/tracker/devdeck.tsx` (new): sets `window.baseURL = '/api/tracker'` and `window.frontendBaseURL = '/tracker'` (Focalboard's own settings for being hosted under a path), fetches the single-user token from `GET /api/tracker/token` (new, in `internal/tracker/tracker.go`) and keeps it as the session token for the WebSocket, renders the app inside `.focalboard-body` / `#focalboard-app` with the `#focalboard-root-portal` element for dialogs, and sizes it to fill the window below its top edge.
- `src/pages/TrackerPage.tsx` (new): lazy-loads the tracker through `@tracker`; `src/types/tracker.d.ts` is the stub devdeck's typecheck sees.
- `src/app/nav.ts`: **Tracker** page in the Work group; routes `/tracker` and `/tracker/*`. Nav tests updated for the shifted menu numbers.

**Plan changes**
- The tracker keeps its own react-router 5 inside devdeck's `/tracker/*` route rather than being moved to devdeck's router now: it works on React 19 and keeps behaviour unchanged. Moving it is stage 3 work.
- react-dnd stays at 14 (Focalboard's version), not 16.
- All translations are kept (small, and the app picks the browser's language).

**Checked in the browser** (test server on 7071, Vite on 5183): the tracker opens in devdeck's shell at `/tracker`; templates listed; board created from a template; board, table and calendar views; card dialog; comment typed in the draft-js editor with live markdown and saved; card dragged between columns; a card renamed through the API appears in the open page over the WebSocket. Production build passes; devdeck's web tests (1144) pass; lint clean.

## Stage 2, branding and single-user screens removed (2026-12-10)

- **Router** (`router.tsx`): login, register, change-password, shared (read-only) board, Mattermost channel and old `/workspace/` routes removed. Pages deleted: `pages/loginPage`, `pages/registerPage`, `pages/changePasswordPage`, `pages/welcome`.
- **Sidebar header** (`sidebarUserMenu.tsx`): shows "Tracker"; no Focalboard logo, version, About link or account menu (log out, change password, invite users). `widgets/icons/focalboard_logo` deleted.
- **Top bar** (`topBar.tsx`): no "Give feedback" or Focalboard help links.
- **Window title** (`setWindowTitleAndIcon.tsx`): board and view, else "Tracker"; the board's icon no longer replaces devdeck's favicon.
- **Not shown**: Mattermost's what's-new message (`boardPage.tsx`); the onboarding tour (no longer started from the welcome template, `boardTemplateSelector.tsx`).
- **Messages**: the new-version banner names the tracker; the WebSocket error has no Focalboard link and says to reload or check devdeck; "not logged in" (in devdeck: the server restarted, so the token changed) offers Reload instead of Log in (`errors.ts`).
- **Import menu**: the Trello, Asana, Notion, Jira and Todoist entries only opened Mattermost docs for separate tools; removed. Import archive and Export archive stay.
- **Cloud limits**: the client no longer requests `/limits` (`octoClient.ts`).
- Left in place but never shown: the onboarding tour components, the Mattermost global header (plugin only), share dialog (hidden for the single user). The `@mattermost/compass-icons` icon font stays (icons only, no branding).

Checked in the browser: sidebar reads "Tracker", no Focalboard/Mattermost text or links on the page, no `/limits` requests, devdeck's favicon kept, Settings menu shows Import (archive), Export archive, language, theme, random icons. Typecheck, build and web tests (1144) pass.

## Stage 2, step 5: web tests on Vitest (2026-12-10)

- Focalboard's 137 Jest test files (with `testUtils.tsx` and `test/` helpers) are back in `src/tracker/`, running as a separate Vitest project `tracker` (`vite.config.ts`): globals on (as in Jest, which also gives Testing Library its automatic cleanup), jsdom URL `http://localhost/` (Jest's default), setup `src/tracker/test/setup.ts` (draft-js shim, jest-dom matchers, a one-call `jest` bridge so Testing Library's `waitFor` advances Vitest's fake timers). devdeck's own tests are the `devdeck` project. Coverage excludes `src/tracker`.
- Dev packages: `@testing-library/user-event` 13 (Focalboard's version; 14 is async and would mean rewriting 64 files), `@testing-library/jest-dom` 6, `redux-mock-store` + types.
- Mechanical changes: `jest.*` → `vi.*`, `mocked` → `vi.mocked`, `requireActual` → `await vi.importActual` (async factories), `act` from `react`, `{thunk}` from redux-thunk 3, `react-beautiful-dnd` → `@hello-pangea/dnd`, `react-router` → `react-router-dom` in tests (here `react-router` is devdeck's v8), mock factories return `default` where the module is a default export, `isomorphic-fetch` dropped (Node has fetch), React 18 typing (`FC` children, implicit `any`).
- React 19 commits a render only when the `act()` around it ends, so tests that rendered and then queried inside one `act()` now use two.
- **Deleted:** `pages/welcome` test (page removed).
- **Rewritten for changed behaviour:** `boardTemplateSelector` — choosing the welcome template does not start the tour; `sidebarSettingsMenu` / `globalHeaderSettingsMenu` — Import shows Import archive and no Trello/Asana/… entries.
- **Corrected:** `select` "can create new option" expected `option-3`, which only passed because under React 17 Enter picked the highlighted option; it now checks the card gets the newly created option. `shareBoard` "Switch without sharing" no longer counts `createGuid` (React 17 timing: the switch was clicked before sharing info had loaded).
- **Snapshots** regenerated (452). Compared with Focalboard's: 331 identical apart from Vitest's notation, 34 differ only in react-select/emotion class names and drag-and-drop attributes, 87 in markup from newer libraries (FullCalendar 6, react-select 5, `@hello-pangea/dnd`), the removed branding (logo, top bar links) and image paths. The regenerated snapshots guard against future changes; they prove nothing about the port by themselves — the behaviour assertions and the browser checks do.

Result: 812 tracker tests and 1144 devdeck tests pass; both typechecks, lint and build clean.

**Open**
- `immutable` 3.7 (a draft-js dependency) has a high-severity advisory (prototype pollution in `fromJS`/`merge`); trivy will flag it. draft-js cannot move off it; replacing the editor is a stage 4 option.
- Gallery view and sidebar drag (the `@hello-pangea/dnd` swap) not yet checked by hand.
- Step 5: Jest tests to Vitest.
- CI scans (gitleaks, semgrep, trivy, CodeQL) on the new code.
- `GET /api/tracker/limits` 404s (cloud-only); harmless.

**Credit restored** (see `credit-plan.md`)
- Root `LICENSE` (AGPL-3.0) back, with the licence line in `README.md`; Focalboard's notices, file headers and "Changed for devdeck" notes kept.
