import { describe, expect, it } from "vitest";

import { clearance, easeLens, lensDot, RADIUS, settled, type Lens } from "./dot-lens";

const lens: Lens = { x: 100, y: 100, on: 1 };
const words = { left: 400, top: 100, right: 800, bottom: 600 };

describe("lensDot", () => {
  it.each([
    ["beyond its reach", 100 + RADIUS, 100, lens],
    ["with the lens gone", 130, 100, { ...lens, on: 0 }],
  ])("leaves a dot alone %s", (_, x, y, l) => {
    expect(lensDot(x, y, l)).toEqual({ x, y, near: 0 });
  });

  it("pushes a dot away from the pointer, more the closer it is", () => {
    const close = lensDot(130, 100, lens);
    const far = lensDot(250, 100, lens);
    expect(close.x).toBeGreaterThan(130);
    expect(close.y).toBe(100);
    expect(close.near).toBeGreaterThan(far.near);
    expect(close.x - 130).toBeGreaterThan(far.x - 250);
  });

  it("does not move the dot right under the pointer, which has no direction to go", () => {
    expect(lensDot(100, 100, lens)).toEqual({ x: 100, y: 100, near: 1 });
  });

  it("does nothing to the dots over the words", () => {
    expect(lensDot(420, 130, { x: 410, y: 130, on: 1 }, words)).toEqual({ x: 420, y: 130, near: 0 });
  });
});

describe("clearance", () => {
  it.each([
    ["inside the words", 500, 300, 0],
    ["half the fade away", 368, 300, 0.5],
    ["well clear", 100, 300, 1],
    ["diagonally past a corner", 400 - 64, 100 - 64, 1],
  ])("%s", (_, x, y, want) => {
    expect(clearance(x, y, words)).toBeCloseTo(want, 5);
  });

  it("is full with no words to keep clear of", () => {
    expect(clearance(0, 0)).toBe(1);
  });
});

describe("easing", () => {
  it("goes to the target a step at a time, and then settles", () => {
    const target: Lens = { x: 300, y: 200, on: 1 };
    let at: Lens = { x: 0, y: 0, on: 0 };
    expect(settled(at, target)).toBe(false);
    let steps = 0;
    while (!settled(at, target) && steps < 200) {
      at = easeLens(at, target);
      steps++;
    }
    expect(steps).toBeGreaterThan(5);
    expect(steps).toBeLessThan(100);
  });
});
