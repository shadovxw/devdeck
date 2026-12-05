import { describe, expect, it } from "vitest";

import { buttonVariants } from "./button";

describe("buttonVariants", () => {
  it.each([
    [{}, "btn btn-primary btn-md"],
    [{ variant: "secondary" }, "btn btn-secondary btn-md"],
    [{ variant: "ghost", size: "sm" }, "btn btn-ghost btn-sm"],
    // Destructive is a ghost with red words, never a red fill.
    [{ variant: "destructive" }, "btn btn-ghost btn-danger btn-md"],
    // The names shadcn's own parts use land on ours: only two heights.
    [{ variant: "outline", size: "lg" }, "btn btn-secondary btn-md"],
    [{ variant: "ghost", size: "icon-xs" }, "btn btn-ghost btn-sm btn-icon"],
  ] as const)("gives %o the classes %s", (options, classes) => {
    expect(buttonVariants(options)).toBe(classes);
  });
});
