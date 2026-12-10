import { describe, expect, it } from "vitest";

import { menuGroups } from "../../pages/home/launch";
import { advance, AT, BUILD, D, HOME, introAt, introMode, orbAlong, skipTo, timesFor, WORD } from "./timeline";

describe("introAt", () => {
  it("starts empty: nothing built, the backdrop up", () => {
    const f = introAt(0);
    expect([f.band, f.gather, f.fill, f.prompt, f.turn, f.exit, f.stream, f.tagline, f.word]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(f.letters.every((l) => l === 0)).toBe(true);
    expect([f.build, f.backdrop, f.canvas]).toEqual([1, 1, 1]);
  });

  it.each([
    ["the band is in", 0.7, (f: ReturnType<typeof introAt>) => f.band, 1],
    ["the D has filled in", D.fill + 0.55, (f: ReturnType<typeof introAt>) => f.fill, 1],
    ["the prompt is drawn", D.prompt + 0.35, (f: ReturnType<typeof introAt>) => f.prompt, 1],
    ["the build's particles are gone under the fill", 2.65, (f: ReturnType<typeof introAt>) => f.build, 0],
    ["the particles have gathered", 3.1, (f: ReturnType<typeof introAt>) => f.gather, 1],
    ["the mark has moved left", 1.95 + BUILD, (f: ReturnType<typeof introAt>) => f.turn, 1],
    ["every letter is up", 2.6 + BUILD, (f: ReturnType<typeof introAt>) => f.letters.at(-1), 1],
    ["the mark has left for the sidebar", 3.42 + BUILD, (f: ReturnType<typeof introAt>) => f.exit, 1],
    ["the particles are in the orb", 4.0 + BUILD, (f: ReturnType<typeof introAt>) => f.stream, 1],
    ["the backdrop is gone", 3.5 + BUILD, (f: ReturnType<typeof introAt>) => f.backdrop, 0],
    ["the canvas is gone at the end", AT.end, (f: ReturnType<typeof introAt>) => f.canvas, 0],
  ])("%s at %ss", (_, t, pick, want) => {
    expect(pick(introAt(t))).toBeCloseTo(want, 5);
  });

  it("forms the D before the wordmark starts", () => {
    const f = introAt(1.85 + BUILD);
    expect([f.fill, f.prompt]).toEqual([1, 1]);
    expect(f.letters[0]).toBe(0);
  });

  it("has a letter per character, rising one after another", () => {
    const f = introAt(2.0 + BUILD);
    expect(f.letters).toHaveLength(WORD.length);
    for (let i = 1; i < f.letters.length; i++) expect(f.letters[i]).toBeLessThanOrEqual(f.letters[i - 1]);
  });

  it("blinks the cursor, then keeps it on", () => {
    expect(introAt(D.cursor - 0.05).cursor).toBe(false);
    expect(introAt(D.cursor + 0.05).cursor).toBe(true);
    expect(introAt(D.cursor + 0.3).cursor).toBe(false);
    expect(introAt(2.5 + BUILD).cursor).toBe(true);
  });
});

describe("the light sweep", () => {
  it("is lit only while it crosses", () => {
    expect(introAt(2.1 + BUILD).sweep).toBe(0);
    expect(introAt(2.5 + BUILD).sweep).toBeCloseTo(1, 5);
    expect(introAt(2.9 + BUILD).sweep).toBe(0);
  });
});

describe("advance and skip", () => {
  it("runs on while the server is there", () => {
    expect(advance(AT.hold - 0.05, 0.1, true)).toBeCloseTo(AT.hold + 0.05, 5);
  });

  it("holds at the lockup while it is not", () => {
    expect(advance(AT.hold - 0.05, 0.1, false)).toBe(AT.hold);
    expect(advance(AT.hold, 0.5, false)).toBe(AT.hold);
    expect(advance(1.0, 0.1, false)).toBeCloseTo(1.1, 5);
  });

  it("skips to the end when ready, to the lockup when not, and never back", () => {
    expect(skipTo(0.5, true)).toBe(AT.land);
    expect(skipTo(0.5, false)).toBe(AT.hold);
    expect(skipTo(AT.land + 0.2, true)).toBe(AT.land + 0.2);
  });
});

describe("introMode", () => {
  const base = { seen: false, effects: "full" as const, reduceMotion: false, webgl: true };
  it.each([
    ["full effects, WebGL: the 3D intro", base, "3d"],
    ["seen this session", { ...base, seen: true }, "none"],
    ["effects off", { ...base, effects: "off" as const }, "none"],
    ["effects reduced: the fade", { ...base, effects: "reduced" as const }, "fade"],
    ["reduce motion: the fade", { ...base, reduceMotion: true }, "fade"],
    ["no WebGL: the SVG lockup", { ...base, webgl: false }, "svg"],
  ])("%s", (_, o, want) => {
    expect(introMode(o)).toBe(want);
  });
});

describe("starting on Home", () => {
  it("does not touch the film before the hand-off", () => {
    for (const t of [0, 1.1, 2.0, AT.hold]) {
      expect(introAt(t, true)).toEqual(introAt(t));
    }
  });

  it.each([
    ["the orb waits in the centre while it forms", HOME.travel, "travel", 0],
    ["half way there", (HOME.travel + HOME.land) / 2, "travel", 0.5],
    ["in its place", HOME.land, "travel", 1],
    ["the backdrop stays up until the orb sets off", HOME.travel, "backdrop", 1],
    ["and is gone before the page fades in", HOME.reveal, "backdrop", 0],
    ["the mark waits in the corner for the page's own", HOME.reveal, "mark", 1],
    ["then gives way to it", HOME.reveal + 0.25, "mark", 0],
    ["the particles stay until the orb has arrived", HOME.land, "canvas", 1],
    ["then Home's orb takes over", HOME.land + 0.3, "canvas", 0],
  ] as const)("%s", (_, t, key, want) => {
    expect(introAt(t, true)[key]).toBeCloseTo(want, 5);
  });

  it("never moves the orb when the app starts elsewhere", () => {
    for (const t of [AT.exit, AT.land, AT.end]) expect(introAt(t).travel).toBe(0);
  });

  it("ends later than elsewhere, with its moments in order", () => {
    expect(timesFor(true)).toBe(HOME);
    expect(timesFor(false)).toBe(AT);
    expect([HOME.travel, HOME.reveal, HOME.land, HOME.end]).toEqual([HOME.travel, HOME.reveal, HOME.land, HOME.end].toSorted((a, b) => a - b));
    expect(skipTo(0.5, true, HOME.land)).toBe(HOME.land);
  });

  it("leaves time for the last part to fade in (pieces.css: 90ms apart, 500ms each)", () => {
    const lastPart = 2 + menuGroups().length;
    expect(HOME.reveal + lastPart * 0.09 + 0.5).toBeLessThanOrEqual(HOME.end);
  });
});

describe("orbAlong", () => {
  const view = { width: 1440, height: 900 };
  const slot = { x: 209, y: 450, r: 264 };

  it("starts in the centre of the window, smaller, and ends as the slot", () => {
    expect(orbAlong(0, slot, view)).toEqual({ x: 720, y: 450, r: 264 * 0.62 });
    expect(orbAlong(1, slot, view)).toEqual(slot);
    expect(orbAlong(0.5, slot, view).x).toBeCloseTo((720 + 209) / 2, 5);
  });

  it.each([
    ["a big orb in a low window is limited by its height", 400, { width: 1600, height: 600 }, 132],
    ["a small one is not shrunk below the least size", 130, view, 100],
    ["one smaller than the least size keeps its own", 80, view, 80],
  ])("%s", (_, r, v, want) => {
    expect(orbAlong(0, { x: 0, y: 0, r }, v).r).toBeCloseTo(want, 5);
  });
});
