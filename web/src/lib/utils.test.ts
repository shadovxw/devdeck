import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it.each(["text-label", "text-sm", "text-base", "text-title", "text-metric"])("keeps %s beside a text colour", (size) => {
    expect(cn(size, "text-ink-3")).toBe(`${size} text-ink-3`);
  });

  it("lets the later size win", () => {
    expect(cn("text-base", "text-label")).toBe("text-label");
  });
});
