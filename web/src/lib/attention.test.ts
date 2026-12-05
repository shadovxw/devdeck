import { describe, expect, it } from "vitest";

import { attention, branchSpread, inFlight } from "./attention";
import type { FeatureSummary } from "./features";
import type { GitRepo } from "./git";
import type { DoctorReport } from "./types";

const repo = (over: Partial<GitRepo> = {}, work: Partial<NonNullable<GitRepo["work"]>> | null = {}): GitRepo => ({
  workspace: "demo",
  workspace_name: "Demo",
  repo: "demo-api",
  path: "/code/demo-api",
  remote: "git@example.com:acme/demo-api.git",
  expected: { name: "", email: "" },
  actual: { name: "", email: "" },
  state: "ok",
  work: work === null ? undefined : { branch: "main", detached: false, upstream: "origin/main", ahead: 0, behind: 0, changed: 0, ...work },
  ...over,
});

const report = (failures: number, warnings: number): DoctorReport => ({ workspace: "demo", checks: [], passed: 3, warnings, failures, checked_at: "" });

const ready = <T,>(data: T) => ({ state: "ready", data }) as const;

describe("attention", () => {
  it("is clear only when every source answered and has nothing", () => {
    const a = attention({ repos: ready([repo(), repo({ repo: "demo-web" })]), doctor: ready(report(0, 0)) });
    expect(a).toMatchObject({ allClear: true, counters: [], repos: 2, loading: false, unknown: [] });
  });

  it("is clear with no workspace to check, and no repositories", () => {
    expect(attention({ repos: ready([]), doctor: { state: "none" } }).allClear).toBe(true);
  });

  it("is never clear while a source has not answered", () => {
    const a = attention({ repos: { state: "pending" }, doctor: ready(report(0, 0)) });
    expect(a).toMatchObject({ allClear: false, loading: true });
  });

  it("is never clear when a source failed, and says which", () => {
    const a = attention({ repos: ready([]), doctor: { state: "error" } });
    expect(a).toMatchObject({ allClear: false, unknown: ["Health"] });
    expect(attention({ repos: { state: "error" }, doctor: ready(report(0, 0)) }).unknown).toEqual(["Repositories"]);
  });

  it("counts problems, with the critical ones first in the words", () => {
    const [c] = attention({ repos: ready([]), doctor: ready(report(1, 4)) }).counters;
    expect(c).toMatchObject({ id: "problems", count: 5, detail: "1 critical · 4 warnings", tone: "critical", to: "/doctor" });
    expect(attention({ repos: ready([]), doctor: ready(report(0, 1)) }).counters[0]).toMatchObject({ detail: "1 warning", tone: "warning" });
  });

  it("reads a health report that is not one as nothing, not as a failure", () => {
    expect(attention({ repos: ready([]), doctor: ready([] as unknown as DoctorReport) }).allClear).toBe(true);
  });

  it.each([
    ["behind", [repo({}, { behind: 2 }), repo({ repo: "b" }, { behind: 1 })], "behind", 2, "3 commits"],
    ["uncommitted", [repo({}, { changed: 4 }), repo({ repo: "b" }, { changed: 5 })], "uncommitted", 2, "9 files"],
    ["no upstream", [repo({}, { upstream: "" })], "no-upstream", 1, "1 branch"],
    ["not cloned", [repo({ state: "missing" }, null), repo({ state: "missing", repo: "b" }, null)], "not-cloned", 2, "2 repositories"],
  ] as const)("counts %s", (_, repos, id, count, detail) => {
    const c = attention({ repos: ready([...repos]), doctor: ready(report(0, 0)) }).counters;
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ id, count, detail, to: "/repos" });
  });

  it("does not count a detached head as having no upstream", () => {
    expect(attention({ repos: ready([repo({}, { upstream: "", detached: true })]), doctor: ready(report(0, 0)) }).counters).toEqual([]);
  });
});

describe("inFlight", () => {
  const f = (steps: number, steps_done: number) => ({ steps, steps_done }) as FeatureSummary;
  it.each([
    [f(51, 19), true],
    [f(10, 10), false],
    [f(0, 0), false],
  ])("%j → %s", (feature, want) => expect(inFlight(feature)).toBe(want));
});

describe("branchSpread", () => {
  it("counts repositories per branch, most used first, skipping detached and missing", () => {
    const list = [repo({ repo: "a" }, { branch: "main" }), repo({ repo: "b" }, { branch: "feat/demo" }), repo({ repo: "c" }, { branch: "main" }), repo({ repo: "d" }, { branch: "x", detached: true }), repo({ repo: "e", state: "missing" }, null)];
    expect(branchSpread(list)).toEqual([
      { branch: "main", repos: 2 },
      { branch: "feat/demo", repos: 1 },
    ]);
  });
});
