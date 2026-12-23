# Projects: a card opens into the project page

When a project card is clicked, the card grows to fill the page area and becomes the project page. Back shrinks it into its card again. One object, list to detail.

## Today

- `WorkspacesPage.tsx:31` calls `navigate("/workspaces/:id", { viewTransition: true })`.
- That runs the generic page change (`design/motion.css`): the old page falls away, the new one rises. The card is not part of it.
- The card is `Card` in `pages/workspaces/WorkspaceCards.tsx`, rendered by `CardFan`. The detail page is `ProjectPage` with `ProjectHeader`.

## Approach: View Transitions, not a hand-made panel

The mockup animates `left/top/width/height` of an overlay. In the app the browser does the measuring for us:

1. On click, set `view-transition-name: project-<id>` on **that card only** (inline style, set in state before `navigate`).
2. `ProjectPage`'s outer surface gets the **same name** for the same id (`project-<id>`).
3. The browser morphs one rectangle into the other: position, size, and a crossfade of the content. Back works the same way, and browser Back and history come free.

Names must be unique on the page, so only the clicked card carries one, and it is removed after the transition (`transition.finished`).

## Steps

1. **Name the pair.** `WorkspaceCards`/`CardFan` take a `transitionId`; `WorkspacesPage` sets it on click. `ProjectPage` wraps its content in a surface with `style={{ viewTransitionName: \`project-${id}\` }}`. Use `flushSync` around the state update so the name is in the DOM before the snapshot.
2. **Give the page a card shape.** The detail surface uses the card's look (`--surface-2`, cut corners) so the morph reads as the card growing. No border, per the Neon rules.
3. **Tune the motion in `design/motion.css`:**
   - `::view-transition-group(project-*)`: 460 ms open, 380 ms back, `cubic-bezier(.2,.8,.2,1)`. Use `--dur-*` tokens where one fits, otherwise add `--dur-open` and `--dur-close`.
   - Old (card) and new (page) images crossfade; the page content (title, text) fades in 10 px up after the rectangle lands, so it is never stretched.
   - The rest of the old page (other cards, wallpaper) fades out fast; the shell stays put.
4. **Keep the title pairing.** `page-title` is already a named layer; the card's `project-name` and the page's `project-title` must not both carry it during this transition. Drop `page-title` for project opens (the card morph replaces it).
5. **Fallbacks.** Effects Off or reduced motion: plain cut. Effects Reduced: simple fade, no morph. Browsers without View Transitions: plain navigation. Reuse `cardMotion()`.
6. **Back and scroll.** The card must be on screen to be the target. If it is scrolled out of view when you go back, the browser falls back to a crossfade, which is acceptable.
7. **Direct URL or reload.** No card to morph from; the normal page-in plays.

## Risks

- A card with `Dossier` open (fan expanded) has a different size than at rest. Snapshot is of the current size, which is fine, but the card's `will-change`/`transform` from `CardFan` can break the named layer; check this first.
- Large `ProjectPage` content makes the snapshot heavy. The browser animates a bitmap, not layout, so this is cheaper than the mockup's width/height animation.
- Two names at once (double click) would break the transition: ignore a click while one runs.

## Done when

- Click a card: it grows to the full page area, title and content settle in after.
- Back (button or browser): it shrinks into the same card.
- Effects Off, Reduced and reduced-motion each behave as above.
- Test: Vitest for the name helper (`project-<encoded id>`, cleared after); browser check on the preview.

## Decision (confirmed 2026-12-18)

The card grows to the **page area only**. The sidebar and top bar stay put, like every other page change.
