import type { CSSProperties } from "react";

// The motion tokens as JavaScript numbers, for animations that CSS can't do
// (shared layout moves). They equal the --dur-* tokens in design/tokens.css;
// motion.test.ts checks that. Reduced motion is handled by <MotionConfig
// reducedMotion="user"> in the app, which turns these moves into cuts.

/** Seconds (what the motion library takes). */
export const duration = { instant: 0.1, quick: 0.18, move: 0.32, scene: 0.7, bounce: 0.52, leave: 0.22, orb: 0.7 } as const;

/** The "move" spring: layout moves and list reorder (stiffness 300, damping 30, about 320 ms). */
export const springMove = { type: "spring", stiffness: 300, damping: 30 } as const;

/**
 * For things you trigger tens of times a day, like the sidebar highlight moving
 * when you change page: quick, no bounce.
 */
export const springSnappy = { type: "spring", duration: 0.2, bounce: 0 } as const;

/**
 * The Projects fan's cards, by how much they may move. A spring keeps its speed when its target changes, so
 * moving from card to card stays one motion. Full goes a little past and back; reduced settles without
 * passing; still is a cut.
 */
export const cardSpring = {
  full: { type: "spring", stiffness: 210, damping: 21 },
  reduced: { type: "spring", stiffness: 210, damping: 29 }, // 2 × √210: no overshoot
  still: { duration: 0 },
} as const;

/** A fan card's size: looser than its move, so with full motion it pops a little past its size and back. */
export const cardPop = {
  full: { type: "spring", stiffness: 170, damping: 13 },
  reduced: { type: "spring", stiffness: 170, damping: 26 }, // 2 × √170: no overshoot
  still: { duration: 0 },
} as const;

/**
 * The motion pass's springs (dev-plans/2026-11-29-cyber-ui), one for each kind of thing that
 * moves: ui for buttons, bars and underlines (snappy, no visible overshoot), panel for panels
 * and dialogs, camera for the world and its light (heavy and slow), orb for the orb's flight.
 */
export const spring = {
  ui: { type: "spring", stiffness: 520, damping: 42, mass: 0.8 },
  panel: { type: "spring", stiffness: 260, damping: 30, mass: 1 },
  camera: { type: "spring", stiffness: 60, damping: 20, mass: 1.4 },
  orb: { type: "spring", stiffness: 140, damping: 22, mass: 1.2 },
} as const;

/** Seconds between neighbours when several things arrive in turn. */
export const gap = { panels: 0.05, rows: 0.02, chars: 0.012 } as const;

/** How much may move: everything; still frames and fades only; or nothing. */
export type MotionLevel = "full" | "reduced" | "off";

/** The level the Effects setting and reduced motion (devdeck's own, or the system's) add up to. */
export const motionLevel = (effects: MotionLevel, reduceMotion: boolean): MotionLevel => (reduceMotion ? "off" : effects);

/** Position in a reading-order stagger. Pair it with the .enter class (40 ms apart). */
export const stagger = (index: number): CSSProperties => ({ "--i": index }) as CSSProperties;
