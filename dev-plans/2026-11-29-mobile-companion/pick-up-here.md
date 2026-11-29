# Mobile and notifications: pick up here

> Written 2026-11-29. **Paused during M0** (try before building). No devdeck code has been written. Next: choose the route in §2.

Details: [`plan.md`](plan.md) (the full design) and [`changes.md`](changes.md) (every M0 result). This file is the summary.

## 1. What was asked

From the phone (Android):
1. Get notifications.
2. Answer Claude Code.
3. Start and stop stacks.
4. See what's in Features.

Use code from GitHub where it helps.

## 2. Decide first: which route

The concern: is this much setup needed on every PC, a work laptop included?

| | **A. Through Claude** (recommended) | **B. Phone screens** (the plan's M3 to M5) |
|---|---|---|
| Reply to Claude | Remote Control | Remote Control |
| Stacks | Ask Claude to run `devdeck up`, `down`, `status` | Buttons in a devdeck phone web app |
| Features | Ask Claude to run `devdeck feature list` or `status`, or read plan files | Features screens |
| Alerts | ntfy (M1, M2) | ntfy (M1, M2) |
| Extra setup per PC | None beyond devdeck, Claude and one ntfy channel | Tailscale, HTTPS, one `tailscale serve` command, pairing |
| New code | Alerts only | Also a second listener, pairing, device tokens, phone screens, a security review |

**Not decided yet.** With A, M3 to M5 become optional, for later. B can be added on top of A at any time.

**What A costs:** no buttons; the PC must be awake with a Claude session connected; it uses the Claude allowance; commands may need approval. `devdeck status` prints a short piece of each failing service's error (`serviceLine` in `internal/cli/cli.go`), which then sits in a transcript stored by Anthropic and could hold something sensitive. `CLAUDE.md` is strict about secrets reaching Claude, so consider leaving the error text out.

**To test A:** start devdeck, then from the phone send `run devdeck status` and `run devdeck feature list`, then one `devdeck up` and `devdeck down` on a demo stack. An installed `devdeck` command wasn't found on PATH or in the usual install folders, so from the repo use `go run ./cmd/devdeck status`. **Not tried yet.**

## 3. M0 results so far

| Check | Result |
|---|---|
| Phone connects to a Desktop app session (Remote Control) | Works |
| Send a prompt from the phone | Works |
| Answer a question from the phone | Works |
| Approve a command from the phone | Works, in the default permission mode. In auto mode it ran without asking |
| Claude's own push notification | **Not working**, cause unknown (below) |
| ntfy test from the PC | Works |
| ntfy with the app swiped away, phone locked about 5 minutes | Works, right away |
| Tailscale Serve | Not tried (paused) |

So **a custom Claude approval tool (plan M6) isn't needed** unless a later test finds a problem, and **ntfy is the way for devdeck's alerts**.

**Claude push, what is known**
- The terminal CLI was signed in with API usage billing, and `/config` had no push setting. After `/login` with the subscription account, *Push when actions required* and *Push when Claude decides* showed, both on. The CLI's version may also have mattered.
- Still no notification for an approval. The Remote Control connection wasn't restarted after the setting changed.
- A push sent by Claude: the first reported *Mobile push requested* and nothing arrived; the second wasn't sent, because the session on the PC counted as active.
- Untried: reconnecting Remote Control; Android notification permission, battery restriction and Do Not Disturb for the Claude app; `/config` showing *No mobile registered*; another window focused or the PC locked.
- Idea if it stays broken: a Claude Code hook that sends "Claude is waiting" through ntfy, replying in the Claude app. Untested with Desktop sessions.

**Not checked:** several Desktop sessions connected at once, an answer after more than 5 minutes, the PC locked.

## 4. Two Claude accounts

- Remote Control needs the phone on the same claude.ai account (and organisation) as the session on the PC. It doesn't work with an API sign-in. ([Claude Code on mobile](https://code.claude.com/docs/en/mobile))
- Whether the Android app can keep two accounts with different emails is unconfirmed: [a feature request](https://github.com/anthropics/claude-code/issues/36151) says you must sign out and in; [a third-party article](https://agentsroom.dev/blog/multiple-accounts-in-the-claude-desktop-app) reports *Add account*. Check the app's account menu.
- ntfy, and phone screens if built, don't depend on the Claude account.

## 5. Setting up a work laptop

Check all of these first. Keep anything about the employer out of this repo.
- The company allows Remote Control, work transcripts on Anthropic's servers included. On Team or Enterprise an admin has to enable it.
- The phone can use that Claude account.
- The company allows service names to go to ntfy.sh, or use an approved ntfy server.
- **Don't join a work laptop to a personal Tailscale network without IT approval.** Android also usually runs only one VPN at a time.

When built, alert setup should be one QR scan on the Notifications page (the plan's M2b says "show the topic": make it a QR). The PowerShell commands used in M0 were only for the test.

## 6. What devdeck has today

- The event bus carries only log batches and `stacks.<workspace>.<stack>` status snapshots. There are no "crashed" events, and image builds publish nothing.
- The Notifications page is a placeholder.
- The terminal commands already exist: `up`, `down`, `status`, `run`, `feature list`, `feature status` (`internal/cli/cli.go`). They talk to the running server.
- The MCP connector's tools are read-only; none starts or stops a stack.

**First code, whichever route:** M1, the event catalog and stack watcher, then M2a (ntfy sender) and M2b (Notifications page). See plan §4 and §8. Note that the bus drops a slow subscriber's oldest events, so the watcher also has to watch `Restarts`.

**If route B is built:** read plan §5.1 first. Tailscale Serve forwards the client's `Host` header and picks the handler by TLS name, so the main port needs to refuse forwarded requests (`X-Forwarded-Host`). Never serve port 7070.

## 7. GitHub research (stars and licences as of 2026-11-29)

| Repo | Stars, licence | Use |
|---|---|---|
| [aliihsaad/WinDock](https://github.com/aliihsaad/WinDock) | 323, MIT | Route B: port its one-time QR pairing and hashed device sessions to Go, with credit. Not its plain-HTTP server. Its forks have no stars |
| [binwiederhier/ntfy](https://github.com/binwiederhier/ntfy) | 36k, Apache-2.0 | The alert app and server |
| [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | 4.3k, MIT | Route B: installable web app |
| [zpao/qrcode.react](https://github.com/zpao/qrcode.react) | 4.3k, ISC | QR codes |
| [Macro-Deck-App/Macro-Deck](https://github.com/Macro-Deck-App/Macro-Deck) | 1.9k, Apache-2.0 | Button-deck ideas |
| [slopus/happy](https://github.com/slopus/happy), [K9i-0/ccpocket](https://github.com/K9i-0/ccpocket), [yuuichieguchi/claude-remote-approver](https://github.com/yuuichieguchi/claude-remote-approver) | MIT | Claude from a phone. Not needed: Remote Control works |
| [tiann/hapi](https://github.com/tiann/hapi) | 5.5k, AGPL-3.0 | Ideas only, never copy code |
| [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy), [KDE/kdeconnect-kde](https://github.com/KDE/kdeconnect-kde) | | General phone and PC tools |

## 8. Loose ends from testing

- The terminal Claude is now signed in with the subscription, not API billing. `/login` switches it back.
- The chat used for M0 was connected with Remote Control and moved from auto to the default permission mode. Disconnect it, or change the mode back, if you want.
- The ntfy test channel isn't used by devdeck: unsubscribe in the phone app.
- If Tailscale was installed for the paused test, it isn't needed for route A.
- Throwaway files (the Tailscale test page and two approval test files) are in the session's temporary folder, not in the repo. A later session can write the test page again.

## 9. Git

At the time of writing, these are **uncommitted on `dev`**: this folder and a two-line pointer in `dev-plans/2026-11-21-desktop-hub/plan.md`. Put them on their own branch; work lands through a PR into `dev`.

## 10. To start again

Paste into a new session:

> Read `dev-plans/2026-11-29-mobile-companion/pick-up-here.md` and `CLAUDE.md`. I want to try route A from my phone first, then plan M1 as a small PR and wait for my OK before coding.
