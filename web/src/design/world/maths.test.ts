import { describe, expect, it } from "vitest";

import { spring } from "../../lib/motion";
import { BUILT_INS } from "../../theme/builtins";
import { blend, contrast } from "../../theme/derive";
import { cameraFor, HOME_CAMERA, LIGHT, PARTICLES, particleBudget, stepSpring, wrapGrid, type Sprung } from "./maths";

describe("cameraFor", () => {
  it.each([
    ["/", HOME_CAMERA],
    ["/overview", { x: 0, y: 0, turn: 0, depth: 1 }],
    ["/workspaces", { x: -1, y: 0, turn: -1, depth: 1 }],
    ["/workspaces/acme", { x: -1, y: 0, turn: -1, depth: 2 }],
    ["/workspaces/acme/edit", { x: -1, y: 0, turn: -1, depth: 3 }],
    ["/features/acme/some-plan", { x: -1, y: 0, turn: -1, depth: 3 }],
    ["/doctor", { x: 1, y: 0, turn: 1, depth: 1 }],
    ["/connections/github", { x: 0, y: 1, turn: 0, depth: 2 }],
    ["/docs/a-guide", { x: 0, y: 1, turn: 0, depth: 2 }],
  ])("stands in the right place for %s", (path, camera) => {
    expect(cameraFor(path)).toEqual(camera);
  });

  it.each(["/nowhere", "/stacks", "/logs", "/images", "/a/b/c/d/e"])("never throws, even for %s, which is no listed page", (path) => {
    const camera = cameraFor(path);
    expect([camera.x, camera.y, camera.turn]).toEqual([0, 0, 0]);
    expect(camera.depth).toBeLessThanOrEqual(3);
  });
});

describe("stepSpring", () => {
  it.each(Object.entries(spring))("brings the %s spring to rest on its target, even in long frames", (_, k) => {
    let s: Sprung = { value: 0, speed: 0 };
    let furthest = 0;
    for (let i = 0; i < 80; i++) {
      s = stepSpring(s, 1, k, 0.05);
      furthest = Math.max(furthest, s.value);
    }
    expect(s.value).toBeCloseTo(1, 2);
    expect(furthest).toBeLessThan(1.1); // no visible overshoot
  });

  it("drifts the camera in 600 to 900 ms: most of the way by then, not all at once", () => {
    const after = (ms: number) => {
      let s: Sprung = { value: 0, speed: 0 };
      for (let t = 0; t < ms; t += 16) s = stepSpring(s, 1, spring.camera, 0.016);
      return s.value;
    };
    expect(after(200)).toBeLessThan(0.6);
    expect(after(900)).toBeGreaterThan(0.95);
  });
});

describe("particleBudget", () => {
  it("keeps every particle while frames come on time, at 60 Hz and on fast screens", () => {
    for (const ms of [16.7, 18.2, 20.8]) expect(particleBudget(PARTICLES.most, ms)).toBe(PARTICLES.most);
  });

  it("draws a quarter fewer when frames are missed, down to the least", () => {
    expect(particleBudget(900, 33)).toBe(675);
    expect(particleBudget(220, 40)).toBe(PARTICLES.least);
    expect(particleBudget(PARTICLES.least, 40)).toBe(PARTICLES.least);
  });
});

describe("the grid and the light", () => {
  it("keeps the grid's shift within one spacing", () => {
    expect([wrapGrid(30), wrapGrid(-50), wrapGrid(5)]).toEqual([6, -2, 5]);
  });

  it("keeps muted text readable on the ground under the light at its strongest", () => {
    const t = BUILT_INS.cyber.tokens;
    expect(contrast(t["--ink-3"], blend(t["--bg"], t["--primary"], LIGHT.peak / 100))).toBeGreaterThanOrEqual(4.5);
  });
});
