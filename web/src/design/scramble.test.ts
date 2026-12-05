import { afterEach, describe, expect, it } from "vitest";

import { mayScramble, scrambled } from "./scramble";

describe("scrambled", () => {
  it("is the words at the end and glyphs of the same length before it", () => {
    expect(scrambled("Repositories", 1, 5)).toBe("Repositories");
    const mid = scrambled("Repositories", 0.5, 3);
    expect(mid).toHaveLength("Repositories".length);
    expect(mid.slice(0, 6)).toBe("Reposi");
    expect(mid.slice(6)).not.toBe("tories");
  });

  it("keeps spaces and never changes length", () => {
    const s = scrambled("Remote hosts", 0.1, 0);
    expect(s[6]).toBe(" ");
    expect(s).toHaveLength(12);
  });

  it("settles the same way every time", () => {
    expect(scrambled("Health", 0.3, 4)).toBe(scrambled("Health", 0.3, 4));
  });
});

describe("mayScramble", () => {
  afterEach(() => {
    delete document.documentElement.dataset.effects;
    delete document.documentElement.dataset.motion;
    delete document.documentElement.dataset.launch;
  });

  it("is for Effects Full only", () => {
    expect(mayScramble()).toBe(false);
    document.documentElement.dataset.effects = "reduced";
    expect(mayScramble()).toBe(false);
  });

  it("holds while a page name is flying in from Home, and when motion is reduced", () => {
    document.documentElement.dataset.effects = "full";
    expect(mayScramble()).toBe(true);
    document.documentElement.dataset.launch = "";
    expect(mayScramble()).toBe(false);
    delete document.documentElement.dataset.launch;
    document.documentElement.dataset.motion = "reduced";
    expect(mayScramble()).toBe(false);
  });
});
