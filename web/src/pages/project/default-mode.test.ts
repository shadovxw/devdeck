import { describe, expect, it } from "vitest";

import type { RunStatus } from "../../lib/types";
import { defaultMode } from "./ProjectHeader";

const run = (stack: string, state: string) => ({ workspace: "demo", stack, state, started_at: "", services: [] }) as RunStatus;

describe("defaultMode", () => {
  it.each([
    { name: "the first when nothing else says", args: [["a", "b"], []], want: "a" },
    { name: "the file's default", args: [["a", "b"], [], "b"], want: "b" },
    { name: "the one picked in the Run menu over the default", args: [["a", "b", "c"], [], "b", "c"], want: "c" },
    { name: "the one running over the picked", args: [["a", "b"], [run("a", "running")], undefined, "b"], want: "a" },
    { name: "a stopped one is not running", args: [["a", "b"], [run("a", "stopped")], undefined, "b"], want: "b" },
    { name: "a pick that no longer exists is ignored", args: [["a", "b"], [], "b", "gone"], want: "b" },
  ] as const)("$name", ({ args, want }) => {
    expect(defaultMode(...(args as unknown as Parameters<typeof defaultMode>))).toBe(want);
  });
});
