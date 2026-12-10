/**
 * The launch intro's timeline (dev-plans/2026-11-21-portfolio-look §8b, P9b), from the owner's
 * design: the particle band sweeps into the D (dev-plans/2026-12-10-splash-intro), the lockup forms, then it hands off to the app and its particles
 * stream into an orb. Starting on Home (dev-plans/2026-11-28-home-split-index, H2), the orb forms
 * in the centre, moves left into its place, and Home fades in a part at a time. Plain numbers
 * only, so it is tested; scene.ts draws them and Intro.tsx moves the DOM parts.
 */

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const outCubic = (x: number) => 1 - (1 - x) ** 3;
export const inCubic = (x: number) => x ** 3;
export const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** How far through a span [start, start + length] time t is, from 0 to 1. */
const span = (t: number, start: number, length: number) => clamp01((t - start) / length);

/**
 * How much longer the particle build of the D (dev-plans/2026-12-10-splash-intro) takes than the
 * old assembly did: everything after the D is formed runs this much later.
 */
export const BUILD = 1.0;

/** The particle build of the D, from the owner's approved preview (variant B). */
export const D = {
  /** The particles start to sweep from the band into the D (plus each one's own delay, up to 0.62). */
  build: 0.3,
  /** How long one particle takes to reach its place in the D. */
  fly: 1.1,
  /** The D fills in under the particles. */
  fill: 1.9,
  /** The `>` draws on. */
  prompt: 2.15,
  /** The `_` cursor starts to blink. */
  cursor: 2.55,
} as const;

/** The moments that matter, in seconds. */
export const AT = {
  /** The app mounts under the stage (if the server answered), so Home's orb slot can be measured. */
  app: 2.6 + BUILD,
  /** The lockup is complete; without the server yet, time holds here. */
  hold: 2.95 + BUILD,
  /** The hand-off starts: the mark flies to the sidebar, the particles stream to the orb. */
  exit: 3.0 + BUILD,
  /** The intro is over and takes itself away (not starting on Home). */
  end: 4.2 + BUILD,
  /** The intro's particles are an orb in place: Home's own orb takes over (not starting on Home). */
  land: 3.9 + BUILD,
} as const;

/** Starting on Home: the orb forms in the centre, then moves to its place on the left. */
export const HOME = {
  /** The orb, formed in the centre, sets off. */
  travel: 4.15 + BUILD,
  /** The page's parts start to fade in, as the orb arrives. */
  reveal: 4.7 + BUILD,
  /** The orb is in its place: Home's own orb takes over. */
  land: 5.05 + BUILD,
  /** Over: late enough for the last part to have faded in (pieces.css, intro-arrive). */
  end: 5.8 + BUILD,
} as const;

/** The moments that differ by where the app starts. */
export const timesFor = (toHome: boolean): { land: number; end: number } => (toHome ? HOME : AT);

/** A circle on screen: where an orb is, and its sphere's radius. */
export type OrbPlace = { x: number; y: number; r: number };

/** How small the centre orb is beside the one on the left, and its least radius in pixels. */
const CENTRE_SCALE = 0.62;
const CENTRE_MIN = 100;

/**
 * The particles' orb on its way from the centre of the window to Home's slot: at 0 in the centre,
 * smaller (never past a fifth or so of the window's height, never bigger than the slot's), at 1
 * the slot itself.
 */
export function orbAlong(travel: number, slot: OrbPlace, view: { width: number; height: number }): OrbPlace {
  const r = Math.min(slot.r, Math.max(CENTRE_MIN, Math.min(slot.r * CENTRE_SCALE, view.height * 0.22)));
  const mix = (from: number, to: number) => from + (to - from) * travel;
  return { x: mix(view.width / 2, slot.x), y: mix(view.height / 2, slot.y), r: mix(r, slot.r) };
}

/** The letters of the wordmark. */
export const WORD = "devdeck";

/** One frame of the intro. Opacities and progress run from 0 to 1. */
export type IntroFrame = {
  /** The band of particles drifting in. */
  band: number;
  /** The D's particles: fading as the D fills in under them. */
  build: number;
  /** The D filling in. */
  fill: number;
  /** The `>` drawing on. */
  prompt: number;
  /** Whether the `_` cursor shows (it blinks, then stays). */
  cursor: boolean;
  /** The band's particles: band → ring around the lockup. */
  gather: number;
  /** Particles: ring → Home's orb. */
  stream: number;
  particles: number;
  /** The D settling and moving left to make room for the wordmark. */
  turn: number;
  /** The mark flying to the page's logo. */
  exit: number;
  /** The whole mark's opacity: 1, fading out as it lands. */
  mark: number;
  /** The light sweeping across the mark, 0 when off. */
  sweep: number;
  /** Each letter of the wordmark rising in. */
  letters: number[];
  /** The whole wordmark (it goes with the hand-off). */
  word: number;
  tagline: number;
  glow: number;
  /** The stage's backdrop: it fades to show the app underneath. */
  backdrop: number;
  /** The intro canvas over the app: it fades as the real orb takes over. */
  canvas: number;
  /** The orb's way from the centre to Home's slot (orbAlong). Stays 0 when not starting on Home. */
  travel: number;
};

/** The intro at time t (seconds). */
export function introAt(t: number, toHome = false): IntroFrame {
  const B = BUILD;
  const turn = inOut(span(t, 1.35 + B, 0.6));
  const exit = inCubic(span(t, AT.exit, 0.42));
  const wordOut = 1 - span(t, 3.05 + B, 0.15);
  return {
    band: span(t, 0, 0.7),
    build: 1 - span(t, 2.2, 0.45),
    fill: outCubic(span(t, D.fill, 0.55)),
    prompt: outCubic(span(t, D.prompt, 0.35)),
    cursor: t >= D.cursor && (t > 2.3 + B || Math.floor((t - D.cursor) / 0.21) % 2 === 0),
    gather: outCubic(span(t, 2.0, 1.1)),
    stream: span(t, AT.exit, 1.0),
    particles: span(t, 0, 0.3),
    turn,
    exit,
    // On Home the mark waits in the corner until the page's own mark fades in there.
    mark: toHome ? 1 - span(t, HOME.reveal, 0.25) : 1 - span(t, 3.35 + B, 0.12),
    sweep: t > 2.2 + B && t < 2.8 + B ? Math.sin(span(t, 2.2 + B, 0.6) * Math.PI) : 0,
    letters: [...WORD].map((_, i) => outCubic(span(t, 1.85 + B + i * 0.05, 0.42))),
    word: (1 - exit) * wordOut,
    tagline: span(t, 2.3 + B, 0.4) * (1 - span(t, 2.9 + B, 0.2)),
    glow: span(t, 1.2, 1.0) * (1 - exit),
    backdrop: 1 - outCubic(span(t, toHome ? HOME.travel + 0.05 : 3.1 + B, 0.4)),
    canvas: 1 - span(t, timesFor(toHome).land, 0.3),
    travel: toHome ? inOut(span(t, HOME.travel, HOME.land - HOME.travel)) : 0,
  };
}

/**
 * The next time to show: time runs on, except at the hold point while the server has not
 * answered (the lockup waits there with a progress line).
 */
export function advance(t: number, dt: number, ready: boolean): number {
  const next = t + dt;
  if (!ready && next >= AT.hold) return Math.max(t, AT.hold);
  return next;
}

/**
 * Where a skip (any key or click) jumps to: the moment the intro's orb is in place and starts to
 * give way to the real one (so the orb never blinks), or the lockup while still waiting.
 */
export const skipTo = (t: number, ready: boolean, land: number = AT.land) => Math.max(t, ready ? land : AT.hold);

/** How the intro plays here, or not at all. */
export type IntroMode = "none" | "3d" | "fade" | "svg";

/**
 * Cold start only, once per app session, and only with effects on. Reduce motion (the
 * app's or the system's) or Reduced effects: a short fade of the flat lockup. No WebGL: the
 * SVG lockup with the same letter reveal.
 */
export function introMode(o: { seen: boolean; effects: "off" | "reduced" | "full"; reduceMotion: boolean; webgl: boolean }): IntroMode {
  if (o.seen || o.effects === "off") return "none";
  if (o.reduceMotion || o.effects === "reduced") return "fade";
  return o.webgl ? "3d" : "svg";
}

/** The flat lockup's own timeline (modes fade and svg): when it is in, and when it may leave. */
export const FLAT = {
  fade: { in: 0.3, leave: 0.6, out: 0.3 },
  svg: { in: 0.4, leave: 1.9, out: 0.4 },
} as const;
