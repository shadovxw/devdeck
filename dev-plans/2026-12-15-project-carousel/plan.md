# Projects page: a coverflow carousel

Replaces the tilt part of the tiled row (`2026-12-15-matrix-backdrop/changes.md`, "Projects page"). That work is still uncommitted.

## What the reference shows

From the screenshot and five frames of the recording (11.6 s, 1216×628):

- One card is **active**, in the middle: flat, the largest, with its **name under it** ("Slow Bloom", "Tidewater", "Nightshift"). The name changes when the active card does.
- Cards beside it are **turned toward the middle** (`rotateY`, about 25–35°), smaller, and each step further out is smaller still. They do not overlap; the gaps are small and even.
- The row is **cut off at the edges** of its stage, with the outer cards fading.
- The active card changes during the recording: at 0.4 s Slow Bloom, at 2.5 s Tidewater, at 4.6 s the cards are mid-move, at 7 s Nightshift, at 10 s Slow Bloom again. So it is a real carousel (reading **b**), and it wraps. The recording does not show what drives it (click, drag, wheel or autoplay).

## Decision to confirm

How the active card changes. Proposed: click a side card, arrow keys, previous/next buttons, a horizontal wheel or swipe. **No autoplay**: the app decided motion is only a signal (`2026-12-15-matrix-backdrop`, calm wallpaper). Clamp at the ends, or loop as the reference seems to? Proposed: loop (five projects, and the reference does).

## Design

### Pose
A pure function `poseFor(offset)`, `offset = i - active` (looped to the shortest way round):

| | active (0) | ±1 | ±2 | ±3 and further |
|---|---|---|---|---|
| `rotateY` | 0 | ∓32° | ∓40° | ∓45° |
| `scale` | 1 | 0.82 | 0.7 | 0.6 |
| `opacity` | 1 | 1 | 0.8 | 0.4, 0 past ±4 |

Left cards turn right and right cards turn left (toward the middle). `x` comes from the spacing rule below. `z-index` falls with `|offset|`.

### Spacing without overlap
The user asked for no overlap, and coverflow normally overlaps. Spacing must clear each card's projected width: `w·cos(θ)·scale` plus the perspective growth of the near edge. The pose function returns `x` per offset, computed so neighbouring projected rectangles keep a gap of at least `0.06·card`. A table test checks this at several widths and card counts (the pattern of the old edge test).

### Rendering
- Set `transformPerspective` (about 1100) on each moving element through motion. Do **not** use `preserve-3d` on the parents.
- The project card has `overflow: hidden` and a radius. A filter, `clip-path` or `overflow` on an ancestor flattens 3D transforms, so none goes on the stage or the row. The fade at the edges is a `mask-image` on the stage (a mask does not flatten children).
- Keep the `fan-grow` trick: draw the card at its largest and scale down, so text stays sharp.
- Sizes: the active card is the card's current size (180–260 px wide, 1.45 tall). Others are the pose's scale of it.

### Interaction
- Click a side card: it becomes active. Click the active card: opens the project (as a click does today).
- Left/Right arrows (roving focus), Home/End; previous/next buttons beside the stage for the mouse.
- Wheel (horizontal) and swipe/drag move one step per gesture, with a short lock so a trackpad does not skip five.
- The details sheet (the dossier that slides up on hover) shows on the active card on hover or keyboard focus, as now.
- The active card at the start: the middle one.

### Title and subtitle
Under the active card: the project name, and the repository count (and the problem or stopped state) in the quiet line style. The card keeps its own name; if it doubles up, hide the one on the card at rest.

### Motion
Map `CardMotion`: `still` jumps to the pose, `reduced` springs without overshoot, `full` springs with it (existing `cardSpring`). No autoplay.

### Keep
- `data-ui="fan-card"` and `data-key` on each card (`lib/carry-card.ts` finds the card for the card-to-project transition).
- The narrow-screen strip, and the vertical centring on the page.
- The black glass, rounded 16 px look of the cards.

### Accessibility
`aria-roledescription="carousel"` on the region, `"slide"` on each card, `aria-current="true"` on the active one, a polite live region saying "Slow Bloom, 3 of 5" when it changes. Cards outside ±3 are `inert`/hidden from the tab order.

## Files
- `web/src/design/fan/CardFan.tsx` (the component; the name can stay).
- `web/src/design/fan/CardFan.test.tsx` (rewritten: pose table, no-overlap table, click/keys/wheel, wrap, reduced motion).
- `web/src/design/pieces.css`: the fan rules; remove the leftover `[data-covered]` and `--strip` rules.
- `dev-plans/2026-12-15-project-carousel/changes.md`.

## Steps
1. Pose function and no-overlap test, no UI.
2. Stage, perspective and mask; render the pose.
3. Active state, click, keys, buttons, wheel/swipe.
4. Title, subtitle, accessibility.
5. Rewrite tests, remove dead CSS, check in the browser at 900, 1280 and 1700 px and with reduced motion.

## Risks
- Chrome flattens 3D under some filters: check the black-glass look does not put a `backdrop-filter` or `filter` on an ancestor of the cards.
- Projected-width maths with perspective: test it numerically, not by eye.
- Five projects fill a stage of 7 visible slots only partly; with fewer cards than slots the loop would show a card twice, so a loop shows each card once and leaves gaps (decide: gaps, or clamp when there are fewer than seven).
