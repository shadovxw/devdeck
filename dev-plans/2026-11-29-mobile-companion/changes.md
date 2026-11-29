# Mobile companion: changes

What changed and why. The plan is [`plan.md`](plan.md).

## 2026-11-29: decisions

The owner answered the plan's §10 and asked to start M0: **Tailscale**, **ntfy.sh** to start, **Remote Control** with its data storage accepted, and an **Android** phone. Whether the Claude plan is eligible is what M0(a) shows.

## 2026-11-29: M0 started

No devdeck code. Results go here as each check is done. Never write topic names, tailnet or PC names, or sign-in names here.

A throwaway test page for (c) lives outside the repo. It listens on `127.0.0.1:7075` and shows `Host`, `Origin`, `X-Forwarded-Host`, `X-Forwarded-Proto` and `Tailscale-User-Login`, for the page and for a WebSocket. Its self-check passes on the PC; it hasn't gone through Tailscale yet. Tailscale wasn't found on the PC at the start.

### (a) Remote Control

| Check | Result |
|---|---|
| A Desktop app session connects and shows on the phone | **works** (Android) |
| A prompt sent from the phone runs | **works** |
| A permission approved from the phone | **works**, in the default permission mode. (In **auto** mode the same kind of command ran without asking) |
| A question answered from the phone | **works** |
| A push arrives when Claude is waiting | **no** notification, before or after enabling the push settings (the Remote Control connection wasn't restarted in between) |
| A push Claude sends itself arrives | First try: the app reported *Mobile push requested*; arrival not confirmed. Second try, after a 30 s wait: **not sent**, because the app counted the session on the PC as active. Retry with another window focused on the PC. The owner then reported that nothing arrived. **Claude push: not working so far**; cause not known (phone settings, push registration and the presence rule are untested). Parked while (b) shows whether the phone receives pushes at all |
| Several Desktop sessions connected at once | not tried |
| An answer given after more than 5 minutes | not tried |
| It works with the PC locked | not tried |

The Claude plan is eligible: the Desktop session connected.

**Push setting not found:** searching `/config` in the PC's terminal CLI found no *Push when actions required*. That CLI was version 2.1.152 and signed in with **API usage billing**, not the subscription the phone uses. Remote Control doesn't support API sign-ins, so this is the likely cause (not confirmed; the version may matter too).

**Fixed:** after `/login` with the subscription account, `/config` showed *Push when actions required* and *Push when Claude decides*, both **on**. Whether they reach the phone for Desktop sessions is the next test.

### (b) ntfy

| Check | Result |
|---|---|
| A test sent from the PC arrives on the phone | **works** (ntfy.sh, Android) |
| It arrives with the ntfy app closed and the screen off | **works**, right away, after about 5 minutes locked with ntfy swiped away |

(b) passes, so ntfy is the way devdeck's alerts reach the phone.

### (c) Tailscale Serve

**Paused** (2026-11-29) before any check: the owner asked whether this much setup is needed on every PC. A lighter route is being considered: ask Claude over Remote Control to run `devdeck status`, `up`, `down` and `feature list` / `status`, which already exist. That would need no Tailscale or companion (M3 to M5 would become optional). Not tried from the phone, and not decided yet.

| Check | Result |
|---|---|
| The page opens on the phone over mobile data | not tried |
| The WebSocket connects | not tried |
| `Host` is the `ts.net` name with the port, on both | not tried |
| The WebSocket's `Origin` is `https://` plus that host | not tried |
| `X-Forwarded-Host` and `Tailscale-User-Login` arrive | not tried |
| Certificate logging (plan §5.1) confirmed | **confirmed** from [Tailscale's HTTPS docs](https://tailscale.com/kb/1153/enabling-https): `<machine>.<tailnet>.ts.net` goes into a public certificate log when that machine gets a certificate. Give the PC a neutral name first, with auto-naming off |
| `serve ... off` closes it | not tried |
