# UI audit: one theme across every page

Source: the owner's audit of 2026-12-04 (kept outside the repo; it names private systems). Six stages; this folder tracks them.

## Decisions (2026-12-05)
- Where the audit and CLAUDE.md differ, CLAUDE.md wins: no card borders, 3/4/6px radii. Paper light is gone (done by `dev-plans/2026-11-29-cyber-ui`); Cyber is the one built-in theme.
- The audit's dark colours are not copied: Cyber's palette stays, and every new token is worked out from the theme's own colours, so custom themes get them too.

## Stages
1. **Tokens** (this change): elevation ladder, visible lines, spacing scale, one label tracking, Geist removed, Docker negative size.
2. Panel, Button, SectionLabel conformance, one reference page.
3. Route transitions (largely in cyber-ui already; check against the audit).
4. DataTable and EmptyState on Repos, Health, Plugins.
5. Overview as a "needs attention" board.
6. Character: stagger, dot grid everywhere, shared-element morph.
