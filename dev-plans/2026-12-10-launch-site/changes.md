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
- Still drawings: the feature panels. Real screenshots need the demo from step 1, so nothing real shows.
- To see it: `python -m http.server 5195 --bind 127.0.0.1 --directory site`, then open `http://localhost:5195`.
