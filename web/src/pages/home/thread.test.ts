import { describe, expect, it } from "vitest";

import { threadPath } from "./thread";

/** The path's numbers: start, two control points, end. */
const points = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

describe("threadPath", () => {
  const orb = { x: 200, y: 400, r: 100 };

  it.each([
    ["a row level with the orb", { x: 660, y: 400 }],
    ["a row above", { x: 660, y: 100 }],
    ["a row below", { x: 660, y: 700 }],
  ])("starts just outside the sphere, towards %s, and ends at the row", (_, end) => {
    const [sx, sy, c1x, c1y, c2x, c2y, ex, ey] = points(threadPath(orb, end));
    expect(Math.hypot(sx - orb.x, sy - orb.y)).toBeCloseTo(104, 0);
    expect(Math.sign(Math.round(sy - orb.y))).toBe(Math.sign(end.y - orb.y));
    expect([ex, ey]).toEqual([end.x, end.y]);
    // It leaves and arrives level, turning part of the way across.
    expect(c1y).toBe(sy);
    expect(c2y).toBe(ey);
    expect(c1x).toBe(c2x);
    expect(c1x).toBeGreaterThan(sx);
    expect(c1x).toBeLessThan(ex);
  });
});
