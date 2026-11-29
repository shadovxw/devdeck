# Mobile: alerts, Claude replies, stacks and features from the phone

> 2026-11-29 · status: **paused during M0; start at [`pick-up-here.md`](pick-up-here.md)**, which also weighs a lighter route (ask Claude to run devdeck's commands, with M3 to M5 optional) that isn't decided yet. Nothing built. · replaces the open parts of [desktop hub §4.10](../2026-11-21-desktop-hub/plan.md#410-phone-and-tablet-companion) · builds on main plan [§5.5 Notifications](../00-implementation-plan.md) and [Features](../2026-11-03-features/plan.md)

## 1. What the phone must do

1. Get notifications.
2. Answer Claude Code: approve a permission, answer a question, send a prompt.
3. Start and stop stacks.
4. Read the content of Features.

## 2. The way to connect

Three pieces, each doing the job it is best at.

| Need | Piece | devdeck code |
|---|---|---|
| Notifications | **ntfy** app on the phone | A small sender (outbound HTTPS only) |
| Answer Claude Code | **Claude app, Remote Control** (official) | None |
| Stacks and Features | **devdeck companion** (installable web app) over **Tailscale Serve** | A second listener, pairing, phone screens |

```
Phone                                   PC (must be awake)
ntfy app      <── ntfy.sh ───────────── devdeck: notification sender (outbound)
Claude app    <── Anthropic ─────────── Claude Code session (outbound)
Browser / PWA ─── tailnet HTTPS ──────> tailscale serve ──> 127.0.0.1:7075 companion ──> supervisor, features
                                                            127.0.0.1:7070 main app (never served)
```

devdeck still listens on `127.0.0.1` only. Nothing is opened to the Wi-Fi or the internet.

### 2.1 Why not the others

| Option | Why not |
|---|---|
| Run or embed WinDock | Plain HTTP, its own Node host, doesn't know stacks or features. Its pairing design is reused (§6) |
| Our own Claude relay, or a third-party Claude phone app | Remote Control already does it, officially |
| Claude Code *channels* | A research preview; a custom channel needs a development flag |
| LAN HTTPS with devdeck's own certificate | Works only at home, needs a certificate trusted on the phone, and devdeck must listen on the network |
| Tailscale as a Go library (`tsnet`) | Avoids installing Tailscale on the PC, but adds a large dependency and devdeck would hold the tailnet key |
| Tailscale Funnel, or any public tunnel | Puts devdeck on the internet. **Never** |
| A native Android app | A lot of work; ntfy already notifies while the phone app is closed |

## 3. Answering Claude Code: Remote Control

From Claude Code's [Remote Control docs](https://code.claude.com/docs/en/remote-control), read 2026-11-29 (parts of the read were summaries, so M0 tests it for real).

- The phone can send prompts, answer permission prompts and Claude's questions, and see the conversation and the diff.
- It works for sessions in the CLI, the **Desktop app's Code tab** and VS Code.
- Turn it on for one session with `/remote-control` (or `/rc`). The Desktop app also has a setting, *Connect new sessions to Remote Control*; the CLI has `/config` → *Enable Remote Control for all sessions*, and *Push when actions required*.
- From a terminal, `claude remote-control` runs a server mode for several sessions. The docs say one remote session per interactive process; whether several Desktop sessions can be connected at once is checked in M0.
- Forwarded dialogs expire after five minutes by default (`dialogExpiry`), from a summarised part of the docs: check what that means for a prompt answered late.

**Costs to accept**
- Needs a Pro, Max, Team or Enterprise plan with a claude.ai sign-in (no API key). On Team and Enterprise, an owner has to enable it. It isn't available through Bedrock, Vertex, Foundry or a gateway.
- While connected, the transcript is stored on Anthropic's servers.
- The PC must stay awake and the Claude process (or app) must stay open.

devdeck does nothing here. It must not also send "Claude is waiting" pushes by default, or every prompt buzzes twice.

**Fallback, only if Remote Control isn't available (M6).** A Claude Code `PermissionRequest` hook of type `http` posting to devdeck, which asks the phone and returns allow or deny. Rules if it is ever built: `onFailure` left unset (devdeck down means Claude shows its normal prompt); installed with preview, confirm and undo (as in [switchboard](../2026-11-21-switchboard/plan.md) S2); approving is its own device permission, off by default; no answer means no decision, never allow. The docs read didn't say what happens on timeout or whether the local prompt shows while the hook waits: test both first.

## 4. Notifications: ntfy

Follows main plan §5.5, with ntfy first.

- **Events (new).** Today only two things publish on the bus: log batches and `stacks.<workspace>.<stack>` status snapshots. A watcher compares each snapshot with the last one:

  | Change | Event |
  |---|---|
  | a service that was never ready in this run → failed | `service.failed_to_start` |
  | ready → restarting or failed | `service.crashed` |
  | restarting → ready, after a crash alert | `service.recovered` |
  | run becomes `running` | `stack.ready` |

  A user's Stop or Stop all (`stopping`, `stopped`) never alerts. Only the service that failed alerts, not the `blocked` ones waiting for it. One crash alert per service per 10 minutes.

  **The bus drops a slow subscriber's oldest events**, so comparing states isn't enough: a quick ready → restarting → ready can arrive as ready → ready. A higher `Restarts` count is also a crash. The watcher keys its memory by workspace, stack and the run's `StartedAt`, so a new run starts clean, and the first snapshot it sees of a run never alerts.

  These names are the one event catalog ([review G6](../01-plan-review.md)) used by the bus, notifications and later flows. Image build events come later (builds publish nothing today).
- **Sender.** One HTTPS POST to ntfy; no library needed. Shoutrrr waits until Telegram, Teams and webhooks.
- **Topic.** devdeck makes a long random topic with `crypto/rand`. The topic and any access token are secrets: OS keyring, masked, never logged. The phone subscribes by scanning or copying it.
- **Message content.** Names and status only. Never `LastError`, log lines, paths or `tool_input`: the ntfy server handles the text. Only a tap link (`Click` or a `view` action) that opens the companion. Never `http` action buttons, and never a token in a message. The link carries the tailnet host name, so it is a setting, off until the companion is set up.
- **Reliability.** Retry queue and a delivery log (SQLite).
- **ntfy.sh or self-hosted.** On ntfy.sh the topic name works as a password. A self-hosted server with access tokens avoids relying on it; for instant delivery to iPhones it needs `upstream-base-url`.
- **Later:** Windows toast, build events, email, Telegram, Teams, webhooks, quiet hours, digest.

## 5. The companion

### 5.1 Network

- A **second listener**, off by default, on `127.0.0.1:7075` (configurable). Its own Echo instance with its own routes; it does not use the main router.
- The owner publishes it to their tailnet. devdeck shows these commands and never runs them:

  ```
  tailscale serve --bg --https=8443 http://127.0.0.1:7075
  tailscale serve --https=8443 http://127.0.0.1:7075 off
  ```

- Needs Tailscale on the PC and the phone, and HTTPS certificates enabled for the tailnet. [Tailscale's certificates are publicly logged](https://tailscale.com/kb/1153/enabling-https), machine and tailnet names included, so give the PC a neutral name in Tailscale (auto-naming off) before it gets a certificate.
- Settings holds the expected host (for example `devbox.example.ts.net:8443`).

**What Tailscale's code does** ([`ipn/ipnlocal/serve.go`](https://github.com/tailscale/tailscale/blob/main/ipn/ipnlocal/serve.go), read 2026-11-29):
- it forwards the **client's `Host` header** unchanged to a TCP backend;
- over TLS it picks the handler by the TLS server name (SNI), **not** by `Host`;
- it sets `X-Forwarded-Host` on every proxied request and adds identity headers.

So the main app's Host check alone does **not** protect port 7070 if someone points Serve at it by mistake: a browser would be refused, but a device on the tailnet could send `Host: 127.0.0.1:7070` itself. **Hardening in M3a:** the main listener refuses any request that carries `X-Forwarded-Host` or `Tailscale-User-Login`, with a test. Check that the Vite dev proxy still works. (This covers Serve's HTTP mode; raw TCP forwarding adds no headers, so the docs must warn against serving 7070 at all.)

### 5.2 Who gets in

All of these must pass on every request, the WebSocket upgrade included:

1. `Host` is exactly the configured one; `Origin`, when sent, matches it. Writes and the WebSocket require an `Origin`.
2. `Tailscale-User-Login` equals the login saved in settings. A second gate only: a program on the PC can forge it by calling `127.0.0.1:7075` directly.
3. A **device token**. Identity headers name a person, not a device, so removing one lost phone needs its own token.

**Pairing**
- Started only in the main app (Settings → Devices). The companion listener can only redeem a code.
- A QR code carries a 32-byte random secret: valid for 2 minutes, single use, only its SHA-256 kept. The secret goes in the URL **fragment**, which the phone sends in a request body, so it isn't in any request log.
- Redeeming it sets a device token in a `__Host-` cookie (`Secure`, `HttpOnly`, `SameSite=Strict`). SQLite stores only the token's SHA-256, the device name, permissions, created and last seen. Expiry and a device limit.
- **Remove** cuts a device off at once and closes its WebSocket. Failed redeems are rate limited.
- **iPhone (check before relying on it):** an app added to the home screen keeps its own storage, apart from Safari. A QR scan opens Safari, so the installed app would start signed out. Pair from inside the installed app, or pair again after installing.

**Permissions per device:** *view* (default), *run* (start and stop stacks). *approve* exists only if M6 is built.

### 5.3 What it can reach

Only this list is mounted. Anything else is 404.

| Route | Permission | Notes |
|---|---|---|
| Redeem a pairing code, who am I | none / any | |
| Projects and their stacks, running stacks | view | Names, states, ports. No commands, paths, env or `LastError` |
| WebSocket | view | **Topic allow-list**: `stacks.*` only. Today's hub accepts any topic, `*` and `logs.*` included, so it needs a filter and its own payload shape |
| Features list, one feature, plan files | view | Read-only. No worktree paths or tool commands. Files go through the existing `feature.ReadFile` checks |
| Start a stack | run | The same checks as the main app (own workspaces only, preflight). Share the handler's logic, don't copy it |
| Stop a stack | run | A confirm tap. Answers 202 at once (the main handler waits up to 60 s, too fragile over mobile data); the phone follows the result on `stacks.*` |
| Audit list entry | | Every start and stop, with the device name |

**Not on the phone:** logs (service output can contain secrets), scripts, reviews, git actions, image builds and pushes, SQL, secrets, the editor, settings, pairing. This keeps the `CLAUDE.md` rule that write actions are local-only; starting and stopping a defined stack is the one thing added.

Responses are built from companion-only types, so a new field in the main API can't leak to the phone by accident.

### 5.4 Phone screens

A separate Vite entry (so the phone doesn't load the whole app), reusing devdeck's API hooks, theme tokens and Markdown view. Neon, light and dark.

- **Stacks:** each with its state dot, Start or Stop, and its services.
- **Features:** list → one feature (branches, PRs and their state, steps done) → plan files.
- **This device:** name, permissions, sign out.

Installable from the browser with [`vite-plugin-pwa`](https://github.com/vite-pwa/vite-plugin-pwa) (cache the app shell only, never API answers).

## 6. Code reused from GitHub

| Source | Licence | How |
|---|---|---|
| [aliihsaad/WinDock](https://github.com/aliihsaad/WinDock) `src/pairing-invites.js`, `src/secure-sessions.js` | MIT | **Port to Go:** the single-use 2-minute QR secret and the hashed device-session store with a limit and revoke. devdeck uses SQLite instead of a JSON file, and adds per-device remove and permissions. Credit in the file header; WinDock's MIT notice in a new `THIRD_PARTY_NOTICES.md` |
| [skip2/go-qrcode](https://github.com/skip2/go-qrcode) or [qrcode.react](https://github.com/zpao/qrcode.react) | MIT / ISC | Dependency for the QR code. Prefer qrcode.react (still updated; go-qrcode's last push was 2024); pin the version |
| [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | MIT | Dependency |
| [binwiederhier/ntfy](https://github.com/binwiederhier/ntfy) | Apache-2.0 | The phone app and server. devdeck only speaks its HTTP API |
| [tailscale/tailscale](https://github.com/tailscale/tailscale) | BSD-3 | The installed app. No code in devdeck |

Not taken from WinDock: its Node host, plain-HTTP transport, PIN login and PC-control features. **Never copy from** AGPL projects (for example `tiann/hapi`) or from repos with no licence.

## 7. Rules that change

The desktop hub pointer is added with this plan. Update the other two in the M3a PR, not before:
- **`CLAUDE.md` Security:** add "An opt-in companion listener, also on `127.0.0.1`, off by default, reached only through the owner's `tailscale serve`; device token required; allow-listed routes." The `127.0.0.1` rule stays. The main app stays without sign-in.
- **Main plan §6.1:** the same, plus the forwarded-header refusal. Device tokens are the first sign-in devdeck has, for the companion only.
- **Desktop hub §4.10 and H10:** point here. This plan proposes answers to its open questions 7 (Tailscale) and 8 (browser app), pending §10. H10 no longer waits for pipelines (approvals come later).

## 8. Slices

Small PRs, about 10 files or fewer, in this order.

| # | What | Done when |
|---|---|---|
| **M0** | **Try before building** (no code): (a) Remote Control on Desktop app sessions, **several at once**: from the phone approve a prompt, answer a question, get the push; answer one after more than 5 minutes, and with the PC locked. (b) Install ntfy and send a test by hand. (c) Tailscale Serve to a throwaway local page **and WebSocket**: both work on the phone over mobile data, the `Host`, `Origin` and other headers are what §5.2 expects, and the certificate logging in §5.1 is confirmed | All three work, or the plan is changed |
| **M1** | Event catalog and the stack watcher (§4), table tests | Crash, failed start, recovery and ready are emitted; a user Stop emits nothing |
| **M2a** | ntfy sender, keyring settings, retry, delivery log (migration `0005`) | A service that fails to start reaches the phone within 10 s |
| **M2b** | Notifications page: set up, show the topic, send test, log | Set up from the UI with no file editing |
| **M3a** | **Security review of §5**, then the companion listener, its guard, the main listener's forwarded-header refusal, `CLAUDE.md` and plan updates | Off: nothing listens on 7075. On: every request without a token is refused. 7070 refuses proxied requests |
| **M3b** | Pairing, device store (migration `0006`), Settings → Devices | A phone pairs once; the code can't be reused; Remove locks it out at once |
| **M3c** | Phone screens, view-only: stacks (live) and features | Live state and a plan file read on the phone; `*` and `logs.*` subscriptions are refused |
| **M4** | Start and stop, *run* permission, confirm, audit list | A view-only device is refused; each action shows the device name |
| **M5** | Installable app (PWA), tap-through links from ntfy; on iPhone, pairing inside the installed app (§5.2) | A crash notification opens that stack on the phone, signed in |
| **M6** | *Only if Remote Control isn't usable:* the hook fallback (§3), with its own review | |

**Tests:** table tests for the watcher; guard tests (wrong Host, missing Origin, wrong login, no token, removed device, forwarded headers on 7070); a test that lists the companion's routes and fails when one is added without updating the list; pairing expiry and reuse.

## 9. Limits and risks

- **The PC must be awake** and devdeck running. A sleeping PC sends and answers nothing. Waking it from the phone is not in this plan.
- Tailscale and ntfy.sh are outside services; each sees what is described above.
- A stolen unlocked phone with *run* can start and stop stacks. Remove it in Settings → Devices, and in Tailscale.
- Starting a stack runs the commands in the project's file. The phone can only start what is already defined, never change it.
- Other devices and shared users on the tailnet can reach the Serve address; the login check and device token are what stop them.
- A work PC or account may not allow Tailscale or Remote Control. Check the policy first.

## 10. Decisions

Answered 2026-11-29.

1. **Tailscale**, not home-Wi-Fi only.
2. **Remote Control**, with the transcript stored on Anthropic's servers accepted. Whether the Claude plan is eligible: M0(a).
3. **ntfy.sh** to start.
4. **Android.** The iPhone notes (§4, §5.2, M5) don't apply for now.
