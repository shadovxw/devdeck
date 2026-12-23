# Launch: website, download and video (changes)

- 2026-12-10: wrote `plan.md`. Nothing is built. Parked until the product is stable.
- 2026-12-10: added `mockup/index.html`, a scroll-driven idea of the landing page (not the real site;
  its panels are drawings). Open it in a browser.
- 2026-12-10: noted the mockup in `plan.md`; the mockup builds the mark without `innerHTML`, for
  the semgrep check.
- 2026-12-24: the owner asked to start the site. Added `site/` (plain HTML, CSS and one script, no build):
  - The mockup's design and copy, split into `index.html`, `style.css` and `main.js`, with its own copies
    of Inter and JetBrains Mono (licences beside them) and a favicon in the site's blue and red.
  - New sections: Privacy and Install (the SmartScreen warning, Smart App Control, the SHA-256 check).
  - Every claim was checked against `docs/`. Added that a remote host needs devdeck's agent.
  - Both big Download buttons link to the newest `devdeck-setup-<version>.exe`, found through GitHub's
    latest-release API; if that fails they open the release page.
  - Without JavaScript the page is complete, with a flat D. With reduced motion the D doesn't turn or glide.
  - On a phone the D fades while text scrolls over it.
  - Buttons are regular ones (sentence case), and buttons and cards have 6px corners instead of the
    cut-corner style, at the owner's request.
- 2026-12-24: `release.yml` no longer cuts a release when only `site/` or `marketing/` changed.
- 2026-12-24: reworked the site after a review the owner passed on:
  - Real app images in `site/img/`: a short clip of a stack starting under the hero, and crops of Git and
    Logs. They come from an isolated devdeck with made-up projects and accounts, so nothing real shows.
    The Claude Code and Docker panels are still drawings.
  - New order: Stacks, Git, Claude Code, Logs, Docker, then Privacy beside Install. Sections are as tall as
    their content instead of a full screen. The D appears only on the first and last screens.
  - New hero, Stacks heading and ending; version, size, "no account" and "no admin rights" under the button.
  - The header button downloads too. Off Windows the buttons read "View on GitHub".
  - `og.png` (1200x630) for link previews. Its address assumes `shadovxw.github.io/devdeck`: change the
    `og:url` and `og:image` lines in `index.html` if the site is hosted elsewhere.
  - Left out: a star count (0 today) and "open source" (there is no licence yet).
- 2026-12-24: the site opens with the app's launch intro, at the owner's request (`site/intro.js`): the same
  timings, particles and shaders as `web/src/design/intro`, in the site's blue and red. It is plain WebGL, no
  three.js, and the D is the site's own. At the end the D and the name move into the hero, and the orb fades.
  It plays once per tab; a key, click or scroll skips it. It doesn't play with reduced motion, without WebGL,
  or on a link to a section. If the app's intro changes, `intro.js` needs the same change by hand.
- 2026-12-24: added PowerShell commands to Install, at the owner's request, with a Copy button. They find
  the newest installer through GitHub's API, download it, and run it only if its SHA-256 is the one GitHub
  lists. Tested in Windows PowerShell 5.1 up to the check; the installer itself was not run.
- 2026-12-24: removed the dot grid from the site's background, at the owner's request.
- 2026-12-24: added `.github/workflows/pages.yml`, which publishes `site/` to GitHub Pages from `main`, and
  changed the link-preview addresses to `devdeck.shadovxw.me`, since the owner wants their own domain.
- To see it: `python -m http.server 5195 --bind 127.0.0.1 --directory site`, then open `http://localhost:5195`.
