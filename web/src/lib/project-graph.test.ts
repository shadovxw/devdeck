import { describe, expect, it } from "vitest";

import type { GitRepo } from "./git";
import { layoutGraph, NODE_W, projectGraph } from "./project-graph";
import type { RunStatus, WorkspaceDetail } from "./types";

const project = {
  id: "acme",
  name: "acme",
  source: "local",
  repos: 3,
  errors: 0,
  warnings: 0,
  workspace: {
    name: "acme",
    root: "../code",
    repos: [
      { id: "demo-api", path: "demo-api" },
      { id: "demo-web", path: "demo-web" },
      { id: "infra", path: "infra", local_only: true },
    ],
  },
  stacks: [
    {
      name: "full",
      compose: [{ id: "db", repo: "infra", file: "docker-compose.yml" }],
      services: [
        { id: "api", repo: "demo-api", kind: "command", port: 18080, after: ["db"] },
        { id: "web", repo: "demo-web", kind: "command", after: ["api", "ghost"] },
      ],
    },
    { name: "empty" },
  ],
  flows: [],
  issues: [],
} as WorkspaceDetail;

const git = [{ repo: "demo-api", work: { branch: "dev", changed: 2 } }, { repo: "demo-web", work: { branch: "main", changed: 0 } }] as unknown as GitRepo[];

const run: RunStatus = {
  workspace: "acme",
  stack: "full",
  state: "running",
  started_at: "2026-11-28T10:00:00Z",
  services: [
    { id: "db", kind: "compose", state: "ready", restarts: 0 },
    { id: "api", kind: "command", state: "ready", port: 18080, restarts: 0 },
    { id: "web", kind: "command", state: "failed", restarts: 1 },
  ],
};

describe("projectGraph", () => {
  it.each([
    {
      name: "a running mode: a repo is one node, with its services folded in",
      mode: "full",
      run,
      // the compose file in infra and both services fold into their repos; no separate service nodes
      nodes: ["repo:demo-api good", "repo:demo-web bad", "repo:infra good"],
      edges: ["after:db:repo:infra->repo:demo-api", "after:api:repo:demo-api->repo:demo-web"],
    },
    {
      name: "a mode with nothing in it shows every repo",
      mode: "empty",
      run: undefined,
      nodes: ["repo:demo-api busy", "repo:demo-web good", "repo:infra none"],
      edges: [],
    },
  ])("$name", ({ mode, run, nodes, edges }) => {
    const g = projectGraph(project, mode, run, git);
    expect(g.nodes.map((n) => `${n.id} ${n.tone}`)).toEqual(nodes);
    // web's "ghost" is not a thing in this mode, so it gets no line
    expect(g.edges.map((e) => e.id)).toEqual(edges);
  });

  it("says what a node is in one line", () => {
    const g = projectGraph(project, "full", run, git);
    const sub = (id: string) => g.nodes.find((n) => n.id === id)?.sub;
    expect(sub("repo:demo-api")).toBe("ready · :18080 · 2 changed");
    expect(sub("repo:demo-web")).toBe("failed");
  });

  it("marks a line done once everything it leaves from is ready", () => {
    const g = projectGraph(project, "full", run, git);
    // infra's compose file is ready, so the line out of it is done; demo-api is ready but demo-web failed, so only that one line is done
    expect(g.edges.map((e) => [e.id, e.done])).toEqual([
      ["after:db:repo:infra->repo:demo-api", true],
      ["after:api:repo:demo-api->repo:demo-web", true],
    ]);
    const half = projectGraph(project, "full", { ...run, services: run.services.map((s) => (s.id === "api" ? { ...s, state: "starting" } : s)) }, git);
    expect(half.edges.map((e) => e.done)).toEqual([true, false]);
    expect(projectGraph(project, "full", undefined, git).edges.every((e) => !e.done)).toBe(true);
  });

  it("lists what each node runs, for its start, stop and restart buttons", () => {
    const g = projectGraph(project, "full", run, git);
    const of = (id: string) => g.nodes.find((n) => n.id === id)?.services;
    expect(of("repo:infra")).toEqual([{ id: "db", compose: true, state: "ready" }]);
    expect(of("repo:demo-web")).toEqual([{ id: "web", compose: false, state: "failed" }]);
    // a repo that runs nothing in this mode has nothing to control
    expect(projectGraph(project, "empty", undefined, git).nodes.every((n) => n.services.length === 0)).toBe(true);
  });

  it("shows the services as stopped when the run is stopped", () => {
    const g = projectGraph(project, "full", { ...run, state: "stopped" }, git);
    expect(g.nodes.find((n) => n.id === "repo:demo-api")).toMatchObject({ sub: "stopped · :18080 · 2 changed", tone: "idle" });
  });

  it("keeps a service with no repo as its own node, and drops repos that run nothing", () => {
    const p = {
      ...project,
      stacks: [{ name: "m", services: [{ id: "nats", kind: "command", port: 4222 }, { id: "api", repo: "demo-api", kind: "command", after: ["nats"] }] }],
    } as WorkspaceDetail;
    const g = projectGraph(p, "m", undefined, git);
    expect(g.nodes.map((n) => n.id)).toEqual(["repo:demo-api", "svc:nats"]);
    expect(g.edges.map((e) => e.id)).toEqual(["after:nats:svc:nats->repo:demo-api"]);
  });

  it("gives a repo that runs several services one named line per service", () => {
    const p = {
      ...project,
      stacks: [
        {
          name: "m",
          services: [
            { id: "api", repo: "demo-api", kind: "command" },
            { id: "worker", repo: "demo-api", kind: "command" },
            { id: "web", repo: "demo-web", kind: "command", after: ["api", "worker"] },
          ],
        },
      ],
    } as WorkspaceDetail;
    const g = projectGraph(p, "m", undefined, git);
    expect(g.nodes.map((n) => n.id)).toEqual(["repo:demo-api", "repo:demo-web"]);
    expect(g.nodes[0].sub).toBe("2 services · stopped · 2 changed");
    expect(g.edges.map((e) => [e.from, e.to, e.label])).toEqual([
      ["repo:demo-api", "repo:demo-web", "api"],
      ["repo:demo-api", "repo:demo-web", "worker"],
    ]);
  });
});

describe("layoutGraph", () => {
  it("reads left to right in start order, ", () => {
    const g = projectGraph(project, "full", run, git);
    const at = layoutGraph(g);
    const x = (id: string) => at.get(id)?.x ?? Number.NaN;
    expect(x("repo:infra")).toBeLessThan(x("repo:demo-api"));
    expect(x("repo:demo-api")).toBeLessThan(x("repo:demo-web"));
    expect(at.size).toBe(g.nodes.length);
    expect(x("repo:demo-api") - x("repo:infra")).toBeGreaterThanOrEqual(NODE_W);
  });
});
