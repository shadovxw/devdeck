# Overview review: backend todo

From the Overview review of 2026-12-15. The UI side is done (see `changes.md`); these need server work.

## 1. `/git/repos` is too slow (review points 1 and 2)

`GET /api/v1/git/repos` took about 6.4 s for 27 repositories, and longer when the machine is busy. The Overview's top strip and Branches card both wait for it, so they sit on "Checking…" for seconds.

The UI now shows quiet text instead of grey boxes, and shows the Health counters as soon as they arrive. The real fix is on the server:
- Cache the last answer and refresh in the background (stale-while-revalidate), so the page opens with data.
- Read repositories in parallel (a worker pool), not one after another.
- Or split a cheap answer (branch, state) from the slow one (changed files, ahead/behind) so Branches can fill first.

Done when: Overview shows branches in under a second on a warm start.

## 2. Machine history starts empty (review point 3)

`/system/machine` (`m.history`) only holds samples since the server started, so CPU and memory charts have one or two points after a restart. The UI now spreads the points across the width, draws a baseline and says "Collecting…".

The fix is on the server: keep the history on disk (or in SQLite) between runs, or fill in the last few minutes when the page opens.

Done when: the charts show the last 3 minutes right after opening the page.

## 3. A way to start Docker (review point 7)

"Docker isn't running" now links to Health. A real "Start Docker" button needs a server action (start Docker Desktop on Windows, the service on Linux). It is a write action, so it needs the confirmation step from the project rules.
