/**
 * The plain parts of Home's dot lens (dev-plans/2026-11-28-home-split-index), so they are tested;
 * DotLens.tsx draws them. The dots are the page's dot grid; near the pointer they are pushed out,
 * grow and take the gradient's colour, as under a lens.
 */

/** The grid's spacing, the same as the page's CSS dot grid. */
export const GAP = 24;
/** How far the lens reaches from the pointer. */
export const RADIUS = 200;
/** How far a dot right under the pointer is pushed. */
const PUSH = 18;
/** Over this distance the lens fades out as it nears the words. */
const FADE = 64;

/** The lens: where it is, and how strong (0 gone, 1 full). */
export type Lens = { x: number; y: number; on: number };

/** A box the lens keeps off, so its dots never cover the words. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** How much of the lens a point gets beside the words: none inside the box, all of it FADE away. */
export function clearance(x: number, y: number, box?: Box): number {
  if (!box) return 1;
  const dx = Math.max(box.left - x, 0, x - box.right);
  const dy = Math.max(box.top - y, 0, y - box.bottom);
  return Math.min(1, Math.hypot(dx, dy) / FADE);
}

/** Where the grid's dot at (x, y) is drawn, and how much the lens is on it (0 to 1). */
export function lensDot(x: number, y: number, lens: Lens, box?: Box): { x: number; y: number; near: number } {
  const dx = x - lens.x;
  const dy = y - lens.y;
  const d = Math.hypot(dx, dy);
  if (lens.on <= 0.01 || d >= RADIUS) return { x, y, near: 0 };
  const near = (1 - d / RADIUS) ** 1.3 * lens.on * clearance(x, y, box);
  if (d === 0) return { x, y, near };
  return { x: x + (dx / d) * near * PUSH, y: y + (dy / d) * near * PUSH, near };
}

/** One step of the lens easing to its target. */
export function easeLens(lens: Lens, target: Lens): Lens {
  return { x: lens.x + (target.x - lens.x) * 0.16, y: lens.y + (target.y - lens.y) * 0.16, on: lens.on + (target.on - lens.on) * 0.1 };
}

/** Whether the lens has arrived, so the frame loop can stop. */
export const settled = (lens: Lens, target: Lens): boolean => Math.hypot(target.x - lens.x, target.y - lens.y) < 0.4 && Math.abs(target.on - lens.on) < 0.01;
