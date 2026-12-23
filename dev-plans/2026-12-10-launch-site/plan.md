# Launch: website, download and marketing video (plan)

Status: **the website is started** (owner, 2026-12-24): a first version is in [`site/`](../../site/),
not published. It began as the mockup ([`mockup/index.html`](mockup/index.html)). The demo, screenshots,
video, signing and launch are not done, and step 0 still comes before sending anyone there.

**When picking this up:** the facts below are from 2026-12-10, so check them again, above all the
latest version, what ships, the signing terms and the DevDeck name. The licence is not decided.

## Goal

A public page that shows what devdeck does, a video of about 75 seconds, and a one-click download of
the Windows installer. Windows only: the Linux binary is the remote agent, not a desktop app, so no
copy may suggest a Linux or macOS app.

## Where things stand

| | Today |
|---|---|
| Releases | Working. Every push to `main` builds, checksums, attests and publishes; latest is v0.4.2 |
| Installer | Per user, no admin, updates itself in the app. **Not code-signed** |
| Website | None (GitHub Pages is off, no homepage on the repo) |
| Licence | **None.** The repo is public, but nobody may legally reuse the code |
| README | Status still says "Phase 0, everything else is planned" |
| Brand | `brand/` exists; the logo and splash are being changed on `feat/splash-intro` |

## Step 0: fix before sending anyone there

1. **Licence.** Suggested: MIT. It also opens free signing (step 4).
2. **README.** Replace the Status and "Planned stack" sections with what ships today, add screenshots.
3. **Only claim what ships.** devdeck finds and lists a project's databases, but browsing, querying
   and migrations are still marked "Phase 6", so don't advertise them. Check every claim in the
   README's first paragraph against the running app.
4. **Name.** Another developer dashboard is already called DevDeck and works with Claude Code
   ([The DropTimes](https://www.thedroptimes.com/node/72810)), and other products use the name too.
   Look at them, and at trademark and domain availability, before buying a domain or making title cards.
5. **Finish the splash/logo work** first, so no screenshot or clip is out of date on day one.

## Step 1: a demo to record

Nothing real may appear on screen.

- Make small `acme-shop` repos (API, web, database) that really start, with a few branches and commits.
  `examples/workspaces/acme-shop` points at `~/code/acme-shop`, which does not exist.
- Record from a **separate local Windows user**. `DEVDECK_DATA_DIR` and `DEVDECK_WORKSPACES_DIR`
  separate devdeck's own data, but GitHub, Docker and keyring logins would still be yours.
- The same account doubles as a clean-machine test of the installer.
- Set up what the later shots need, or cut the shot:

  | Shot | Needs |
  |---|---|
  | Git across two accounts | Two throwaway GitHub accounts with neutral names (check GitHub's account rules) |
  | Docker image build | A demo Docker Hub namespace |
  | Remote host versions | A local VM or container standing in for the host |
  | Claude Code | Signed in, with no account email on screen |

Done when: every shot in the table below can be run through once, and no real name appears.

## Step 2: video

Message: *One click starts your whole stack. Logs, git and Docker in one window.*

| Time | Shot |
|---|---|
| 0–6s | The problem: five terminals and tabs |
| 6–14s | Splash intro into Home |
| 14–28s | Open the project, start the stack, services turn green |
| 28–40s | Live logs, then stop and restart from the overview canvas |
| 40–52s | Git across two accounts |
| 52–62s | Docker image build, remote host versions |
| 62–70s | Claude Code reading stack and logs |
| 70–78s | Download for Windows, URL |

- **Capture:** OBS at 1080p60 for the intro and orb (3D looks choppy in browser recordings);
  Playwright (already in `web/`) for repeatable page captures and screenshots.
- **Edit:** Remotion for titles, zooms and captions, in `marketing/video/`; ffmpeg to compress.
  Remotion is free for individuals and teams of up to 3
  ([licence](https://www.remotion.dev/docs/license/faq)).
- **Sound:** captions plus licensed music first; voiceover only if you want it.
- **Outputs:** 75s (YouTube), 20s cut (social), short silent loop (website hero). Keep large video
  files out of git.

## Step 3: website

Plain HTML and CSS in `site/`, hosted free on GitHub Pages. No framework: it is one page.

**Mockup (done, 2026-12-10):** [`mockup/index.html`](mockup/index.html), opened in a browser. The D
is the centrepiece: it turns in 3D and changes side as you scroll, with Stacks, Logs, Git, Docker and
hosts, and Claude Code sections, ending on the download button. Its panels are drawings with made-up
data, to be replaced by real screenshots and the video. It reads the fonts from `web/node_modules`
where the browser allows it, so the real site still needs its own copies.

Sections: hero (loop and Download) → three or four features with real screenshots → full video →
how to install, including the SmartScreen warning → privacy (local only, what the update check sends)
→ GitHub and docs links.

- **Look:** reuse the colours and type in `web/src/design/tokens.css`; self-host the fonts.
- **Download button:** links to `releases/latest` on GitHub. A few lines of script ask GitHub's
  latest-release API for the `.exe` and link straight to it, because the file name has the version in
  it. The site never hosts the binary, so checksums and attestation stay valid.
- **Release filter (done, 2026-12-24):** `.github/workflows/release.yml` skips a release when only
  `site/`, `marketing/`, docs or plans changed. Keep it in the same PR as the site.
- **Deploy (workflow written, 2026-12-24):** `.github/workflows/pages.yml` on push to `main` for `site/**`, actions pinned to commit SHAs.
  Needs Pages turned on with "GitHub Actions" as the source.
  PRs land in `dev`, so a site edit goes live only after `dev` is merged into `main`.
- **Domain:** `devdeck.shadovxw.me`, set in the repo's Pages settings, with a DNS CNAME to `shadovxw.github.io`.

Done when: it works on a phone, the button downloads the newest installer, and no real names appear.

## Step 4: trust the download

An unsigned installer shows a SmartScreen warning, and Smart App Control may block it.

- **SignPath Foundation:** free signing for open-source projects; needs an OSI licence and an
  automated build ([terms](https://signpath.org/terms)). Acceptance is not guaranteed. Windows will
  show **SignPath Foundation** as the publisher, not you; their terms also require a credit line,
  multi-factor sign-in for the team and no proprietary parts.
- **Azure Artifact Signing:** individuals appear limited to the US and Canada
  ([Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/5810735/cant-create-a-new-trusted-signing-individual-ident),
  not checked against the official page).
- **Paid certificate** from a commercial authority: the fallback.
- Meanwhile: say it plainly on the site and show how to check the SHA-256.
- Later: a `winget` listing, so people can `winget install` it.

## Step 5: launch

Add the site URL and topics to the GitHub repo, then post: Show HN, Reddit (r/golang, r/vscode,
read each one's self-promotion rules), LinkedIn, dev.to, Product Hunt. Measure with the release
download counts; no tracking on the site.

## Order

0 → 1 → 3 (with screenshots) → 2 → 4 → 5. Apply for signing as soon as the licence is in, since the
answer takes a while. The site can go live before the video is ready.

## What Claude needs, and what only you can do

| Claude | You |
|---|---|
| Demo repos, README, site, Pages workflow, release filter | Choose the licence and name |
| Playwright captures, Remotion project, captions, copy drafts | Create the second Windows user, run OBS |
| Skills: `run` and the built-in browser (here already); `frontend-design` and `Marketing` plugins (optional) | Record voiceover if wanted, upload the video |
| Tools: Node, Playwright, Remotion, ffmpeg, OBS, `gh` | Enable Pages, apply for signing, post the launch, run git |

## Skills and plugins

- **Already in Claude Code:** the `run` skill (start the app and screenshot it) and the built-in browser.
- **Optional plugins from the Anthropic directory:** `frontend-design` (the site) and `Marketing` (copy
  and launch posts). Neither is required.
- **In the repo:** Playwright in `web/`.

## Sources

- [SignPath terms](https://signpath.org/terms)
- [Microsoft Q&A: individual identity validation](https://learn.microsoft.com/en-us/answers/questions/5810735/cant-create-a-new-trusted-signing-individual-ident)
- [The DropTimes: the other DevDeck](https://www.thedroptimes.com/node/72810)
- [Remotion licence FAQ](https://www.remotion.dev/docs/license/faq)
