/**
 * The world's plain parts (dev-plans/2026-11-29-cyber-ui), without three.js or the DOM, so they
 * are tested: where the camera stands for each page, a spring that runs inside a frame loop, and
 * how many particles a machine can carry.
 */
import { NAV_ITEMS, sidebarPathOf } from "../../app/nav";

/** Where the camera stands: sideways, up or down, turned, and how far in. Home is all zeros. */
export type Camera = { x: number; y: number; turn: number; depth: number };

export const HOME_CAMERA: Camera = { x: 0, y: 0, turn: 0, depth: 0 };

/** Each sidebar group's corner of the world. A group that isn't here (Home's own) is at the origin. */
const SECTIONS: Record<string, Pick<Camera, "x" | "y" | "turn">> = {
  Work: { x: -1, y: 0, turn: -1 },
  Run: { x: 1, y: 0, turn: 1 },
  Data: { x: 1, y: -1, turn: 0.5 },
  Automate: { x: -1, y: -1, turn: -0.5 },
  System: { x: 0, y: 1, turn: 0 },
};

const DEEPEST = 3;

/**
 * The camera for a page: its group's corner, and one step further in for each level down
 * (Projects, a project, its editor), so going back comes out again. An address no page has
 * (the not-found page) stays at its depth in the middle.
 */
export function cameraFor(pathname: string): Camera {
  const listed = sidebarPathOf(pathname);
  // Looked up rather than asked for (navByPath), which throws for an address no page has.
  const group = NAV_ITEMS.find((i) => i.path === listed)?.group ?? "";
  const depth = Math.min(pathname.split("/").filter(Boolean).length, DEEPEST);
  return { ...(SECTIONS[group] ?? HOME_CAMERA), depth };
}

export type Sprung = { value: number; speed: number };

type SpringShape = { stiffness: number; damping: number; mass: number };

/** Small enough that the stiffest spring (lib/motion.ts) stays stable. */
const STEP = 1 / 240;

/**
 * One frame of a spring pulling `s` toward `target`, for values moved inside a frame loop,
 * where the motion library's own springs can't reach. It takes the same stiffness, damping and
 * mass. A long gap counts as a tenth of a second.
 */
export function stepSpring(s: Sprung, target: number, k: SpringShape, seconds: number): Sprung {
  let { value, speed } = s;
  for (let left = Math.min(seconds, 0.1); left > 0; left -= STEP) {
    const h = Math.min(STEP, left);
    speed += (((target - value) * k.stiffness - speed * k.damping) / k.mass) * h;
    value += speed * h;
  }
  return { value, speed };
}

export const PARTICLES = { most: 900, least: 200 } as const;

/**
 * Frames this far apart on average mean frames are being missed. The loop draws at most 60 a
 * second, which on a 144 Hz or 165 Hz screen comes to one every 18 to 21 ms, so the line is
 * above that rather than at 16.
 */
export const SLOW_FRAME_MS = 24;

/** How many particles to draw next, given how far apart the last frames were. */
export const particleBudget = (count: number, averageMs: number): number => (averageMs > SLOW_FRAME_MS ? Math.max(PARTICLES.least, Math.round(count * 0.75)) : count);

/** The most the world shifts with the pointer, in pixels. */
export const PARALLAX_PX = 8;

/** The soft light's strongest point, as the accent's share in percent (muted text must stay readable on it), and how much of it shows at rest. */
export const LIGHT = { peak: 9, resting: 0.65 } as const;

/** The dot grid's spacing, as the launch intro's. */
export const GRID_PX = 24;

/** A shift of the grid kept within one spacing either way: it repeats, so it looks the same and never shows an edge. */
export const wrapGrid = (px: number): number => px % GRID_PX;
