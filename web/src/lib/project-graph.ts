import dagre from "@dagrejs/dagre";

import type { GitRepo } from "./git";
import type { RunStatus, WorkspaceDetail } from "./types";

/** What a node's state reads as: good (ready, up, clean), busy (starting), bad (failed, down), idle (not running), none (nothing to say). */
export type Tone = "good" | "busy" | "bad" | "idle" | "none";

/** A repo (with every service it runs folded in), or a service that has no repo (like a message broker). */
export type GraphNode = {
  id: string;
  kind: "repo" | "service";
  label: string;
  /** One short line under the label: a state and port, an engine. */
  sub: string;
  tone: Tone;
  /** What the node runs (empty for a repo that runs nothing in this mode): the targets of its start/stop/restart buttons. */
  services: NodeService[];
};

/** One thing a node runs. A compose file can be stopped and started but not restarted. */
export type NodeService = { id: string; compose: boolean; state: string };

/** A start-order line: B starts after A. A repo that runs several services has one named line per service. `done` is true once everything the line leaves from is ready. */
export type GraphEdge = { id: string; from: string; to: string; kind: "after"; label?: string; done: boolean };

export type ProjectGraph = { nodes: GraphNode[]; edges: GraphEdge[] };

const BUSY = new Set(["waiting", "building", "starting", "restarting", "stopping"]);

function serviceTone(state: string | undefined): Tone {
  if (!state || state === "stopped") return "idle";
  if (state === "ready") return "good";
  if (BUSY.has(state)) return "busy";
  return "bad";
}

/** One thing a run mode starts: a service or a compose file. */
type Def = { id: string; repo?: string; after: string[]; port?: number; compose?: boolean };

/** The tone of a group of services: bad if any is, else busy if any is, else good only when all are ready. */
function groupTone(tones: Tone[]): Tone {
  if (tones.includes("bad")) return "bad";
  if (tones.includes("busy")) return "busy";
  return tones.every((t) => t === "good") ? "good" : "idle";
}

/**
 * The project as a graph for the Overview canvas (dev-plans/2026-11-22-projects §4.3, PJ8): how one
 * run mode starts, in order. Two kinds of node: a repo (every service it runs is folded into it) and a
 * service with no repo. Edges: A -> B when B starts after A (one named line per service when the repo
 * runs several). Repos that run nothing in this mode are left out, unless the mode runs nothing at all.
 * The live state comes from the run and git.
 */
export function projectGraph(
  project: WorkspaceDetail,
  mode: string | undefined,
  run: RunStatus | undefined,
  git: GitRepo[],
): ProjectGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const repos = project.workspace?.repos ?? [];
  const repoIds = new Set(repos.map((r) => r.id));
  const stack = project.stacks.find((s) => s.name === mode);
  const live = (id: string) => (run && run.state !== "stopped" ? run.services.find((s) => s.id === id) : undefined);

  const defs: Def[] = [
    ...(stack?.compose ?? []).map((c, i) => ({ id: c.id ?? `compose-${i + 1}`, repo: c.repo, after: c.after ?? [], compose: true })),
    ...(stack?.services ?? []).map((s) => ({ id: s.id, repo: s.repo, after: s.after ?? [], port: s.port })),
  ].map((d) => ({ ...d, repo: d.repo && repoIds.has(d.repo) ? d.repo : undefined }));
  const byRepo = (id: string) => defs.filter((d) => d.repo === id);
  const nodeOf = (d: Def) => (d.repo ? `repo:${d.repo}` : `svc:${d.id}`);
  const stateOf = (d: Def) => live(d.id)?.state ?? "stopped";
  const portOf = (d: Def) => live(d.id)?.port ?? d.port;
  const servicesOf = (ds: Def[]): NodeService[] => ds.map((d) => ({ id: d.id, compose: d.compose === true, state: stateOf(d) }));

  for (const r of repos) {
    const mine = byRepo(r.id);
    if (defs.length > 0 && mine.length === 0) continue;
    const g = git.find((x) => x.repo === r.id);
    const changed = g?.work?.changed ?? 0;
    const branch = g?.work?.branch;
    let sub: string;
    let tone: Tone;
    if (mine.length === 0) {
      sub = [branch, changed > 0 ? `${changed} changed` : branch ? "clean" : r.local_only ? "local only" : ""].filter(Boolean).join(" · ");
      tone = changed > 0 ? "busy" : branch ? "good" : "none";
    } else {
      const states = mine.map(stateOf);
      const state = states.every((x) => x === states[0]) ? states[0] : `${states.filter((x) => x === "ready").length}/${mine.length} ready`;
      const port = portOf(mine[0]);
      const what = mine.length === 1 ? [state, port ? `:${port}` : ""].filter(Boolean).join(" · ") : `${mine.length} services · ${state}`;
      sub = [what, changed > 0 ? `${changed} changed` : ""].filter(Boolean).join(" · ");
      tone = groupTone(states.map(serviceTone));
    }
    nodes.push({ id: `repo:${r.id}`, kind: "repo", label: r.id, sub, tone, services: servicesOf(mine) });
  }
  for (const d of defs) {
    if (d.repo) continue;
    const port = portOf(d);
    nodes.push({ id: `svc:${d.id}`, kind: "service", label: d.id, sub: [stateOf(d), port ? `:${port}` : ""].filter(Boolean).join(" · "), tone: serviceTone(stateOf(d)), services: servicesOf([d]) });
  }

  // Start order: one line per service that something starts after, named when its repo runs several.
  const seen = new Set<string>();
  for (const d of defs) {
    for (const a of d.after) {
      const from = defs.find((x) => x.id === a);
      if (!from) continue;
      const [f, t] = [nodeOf(from), nodeOf(d)];
      const key = `${from.id}:${f}->${t}`;
      if (f === t || seen.has(key)) continue;
      seen.add(key);
      const done = defs.filter((x) => nodeOf(x) === f).every((x) => stateOf(x) === "ready");
      edges.push({ id: `after:${key}`, from: f, to: t, kind: "after", label: from.repo && byRepo(from.repo).length > 1 ? from.id : undefined, done });
    }
  }

  return { nodes, edges };
}

export const NODE_W = 270;
export const NODE_H = 58;

/** Places the nodes left to right in start order (what starts first is leftmost) with dagre. Returns each node's top-left. */
export function layoutGraph(g: ProjectGraph): Map<string, { x: number; y: number }> {
  const d = new dagre.graphlib.Graph();
  d.setGraph({ rankdir: "LR", nodesep: 22, ranksep: 70, marginx: 8, marginy: 8 });
  d.setDefaultEdgeLabel(() => ({}));
  for (const n of g.nodes) d.setNode(n.id, { width: NODE_W, height: NODE_H });
  for (const e of g.edges) d.setEdge(e.from, e.to);
  dagre.layout(d);
  const out = new Map<string, { x: number; y: number }>();
  for (const n of g.nodes) {
    const p = d.node(n.id);
    out.set(n.id, { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 });
  }
  return out;
}
