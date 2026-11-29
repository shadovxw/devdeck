import { describe, expect, it } from "vitest";

import { NAV, NAV_ITEMS } from "../../app/nav";
import type { RunStatus, ServiceStatus } from "../../lib/types";
import { menuGroups, orbStatus, searchPages } from "./launch";

const svc = (id: string, state: ServiceStatus["state"]): ServiceStatus => ({ id, kind: "command", state, restarts: 0 });
const run = (stack: string, state: RunStatus["state"], services: ServiceStatus[] = [svc("api", "ready")]): RunStatus => ({
  workspace: "acme",
  stack,
  state,
  started_at: "",
  services,
});

describe("searchPages", () => {
  it.each([
    ["a name's start", "sta", "/stacks"],
    ["any word of a name", "hosts", "/hosts"],
    ["ignores case", "LOGS", "/logs"],
    ["a sub-page by name", "images", "/images"],
  ])("best match first: %s", (_, q, want) => {
    expect(searchPages(q)[0]?.path).toBe(want);
  });

  it("offers nothing for nothing typed", () => {
    expect(searchPages("  ")).toEqual([]);
  });

  it.each([
    ["Home", "home", "/"],
    ["an unbuilt page", "databases", "/databases"],
  ])("leaves out %s", (_, q, path) => {
    expect(searchPages(q).map((p) => p.path)).not.toContain(path);
  });

  it("finds sub-pages by their parent, and pages by what they are for", () => {
    expect(searchPages("stacks").map((p) => p.path)).toEqual(expect.arrayContaining(["/stacks", "/logs"]));
    expect(searchPages("folder").map((p) => p.path)).toContain("/workspaces");
  });

  it("ranks a name match above a group match and keeps at most the limit", () => {
    const r = searchPages("s", NAV_ITEMS, 3);
    expect(r).toHaveLength(3);
    expect(r[0].label.toLowerCase().startsWith("s")).toBe(true);
  });
});

describe("orbStatus", () => {
  it.each([
    ["not loaded yet", undefined, "idle", "Idle"],
    ["nothing running", [], "idle", "Idle · Ready"],
    ["one running", [run("web", "running")], "idle", "Idle · 1 stack running"],
    ["two running", [run("web", "running"), run("jobs", "running")], "idle", "Idle · 2 stacks running"],
    ["a stack starting: it thinks", [run("web", "running"), run("jobs", "starting")], "thinking", "Thinking · starting jobs"],
    ["a stack stopping", [run("web", "stopping")], "thinking", "Thinking · stopping web"],
    ["a failed service", [run("web", "degraded", [svc("api", "failed"), svc("db", "ready")])], "idle", "Idle · 1 service needs a look"],
  ] as const)("%s", (_, runs, state, text) => {
    expect(orbStatus(runs as RunStatus[] | undefined)).toEqual({ state, text });
  });
});

describe("menuGroups", () => {
  const groups = menuGroups();
  const entries = groups.flatMap((g) => g.entries);

  it("lists every built sidebar page but Home, in the sidebar's order, numbered from the top", () => {
    const sidebar = NAV.flatMap((g) => g.items).filter((i) => i.built && i.path !== "/");
    expect(entries.map((e) => e.item.path)).toEqual(sidebar.map((i) => i.path));
    expect(entries.map((e) => e.index)).toEqual(entries.map((_, i) => i));
    expect(entries.map((e) => e.item.path)).not.toContain("/databases");
  });

  it("puts Overview above the groups with no heading, and names the rest with their words", () => {
    expect(groups.map((g) => [g.name, g.blurb])).toEqual([
      [undefined, undefined],
      ["Work", "your code"],
      ["Run", "what's running"],
      ["System", "setup"],
    ]);
    expect(groups[0].entries.map((e) => e.item.path)).toEqual(["/overview"]);
  });

  it("colours each group", () => {
    expect(groups.map((g) => g.tone)).toEqual(["run", "work", "run", "system"]);
  });

  it("offers a page's built sub-pages only", () => {
    const subs = (path: string) => entries.find((e) => e.item.path === path)?.subs.map((s) => s.path);
    expect(subs("/stacks")).toEqual(["/logs", "/images"]); // Resources isn't built yet
    expect(subs("/connections")).toEqual(["/connections/github", "/connections/docker", "/claude"]);
    expect(subs("/doctor")).toEqual([]); // Findings isn't built yet
  });

  it("gives every page a hint", () => {
    expect(entries.filter((e) => !e.item.hint).map((e) => e.item.path)).toEqual([]);
  });
});
