import "@xyflow/react/dist/base.css";

import { Controls, Handle, MarkerType, Panel, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Box, FolderGit2 } from "lucide-react";
import { useState } from "react";

import { useGitRepos } from "../../lib/git";
import { layoutGraph, projectGraph, type GraphNode } from "../../lib/project-graph";
import type { RunStatus, WorkspaceDetail } from "../../lib/types";
import { defaultMode } from "./ProjectHeader";

/** Which tab a click on a node opens. */
export type OverviewTarget = "code" | "run";

const ICON = { repo: FolderGit2, service: Box } as const;

type CardNode = Node<GraphNode, "card">;

function Card({ data }: NodeProps<CardNode>) {
  const Icon = ICON[data.kind];
  return (
    <div data-ui="flow-node" data-kind={data.kind} data-tone={data.tone} className="flex h-full w-full items-center gap-3 px-3">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Icon size={16} aria-hidden data-ui="flow-icon" className="shrink-0" />
      <div className="flex min-w-0 flex-col">
        <span data-ui="flow-kind">{data.kind}</span>
        <b className="truncate text-[13.5px] text-ink">{data.label}</b>
        {data.sub && <span className="truncate font-mono text-[11px] text-ink-3">{data.sub}</span>}
      </div>
      <span data-ui="flow-dot" aria-hidden className="ms-auto shrink-0" />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { card: Card };

/**
 * A project's Overview (dev-plans/2026-11-22-projects §4.3, PJ8): how one run mode starts, as a
 * canvas read left to right in start order. Two kinds of node (repo, service), a line for
 * "starts after", and live state on every node. A click opens the tab about that node.
 * Read-only for now; editing the file from the canvas comes with project.yaml (PJ9).
 */
export function ProjectOverview({ project, runs, onOpen }: Readonly<{ project: WorkspaceDetail; runs: RunStatus[]; onOpen: (tab: OverviewTarget) => void }>) {
  const modes = project.stacks.map((s) => s.name);
  const mine = runs.filter((r) => r.workspace === project.id);
  const [picked, setPicked] = useState<string>();
  const mode = picked && modes.includes(picked) ? picked : defaultMode(modes, mine, project.default_mode);
  const run = mine.find((r) => r.stack === mode);
  const running = run !== undefined && run.state !== "stopped";
  const git = useGitRepos();

  // A few dozen nodes at most, so building and laying out on each render is cheap (and React Compiler memoizes it).
  const graph = projectGraph(project, mode, run, (git.data ?? []).filter((g) => g.workspace === project.id));
  const at = layoutGraph(graph);

  const nodes: CardNode[] = graph.nodes.map((n) => ({
    id: n.id,
    type: "card",
    data: n,
    position: at.get(n.id) ?? { x: 0, y: 0 },
    draggable: false,
    connectable: false,
    ariaLabel: `${n.kind} ${n.label}${n.sub ? `, ${n.sub}` : ""}`,
  }));
  const edges: Edge[] = graph.edges.map((e) => ({
    id: e.id,
    source: e.from,
    target: e.to,
    type: "smoothstep",
    className: `flow-edge-${e.kind}${e.done && running ? " flow-edge-on" : ""}`,
    label: e.label,
    labelStyle: { fontSize: 10, fill: "var(--ink-3)" },
    labelBgStyle: { fill: "var(--bg)" },
    animated: e.kind === "after" && run?.state === "starting",
    markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: e.done && running ? "var(--good)" : undefined },
  }));

  const problems = [
    ...project.issues.filter((i) => i.severity === "error").map((i) => i.message),
    ...(run?.services ?? []).filter((s) => s.state === "failed" || s.state === "blocked").map((s) => `${s.id} ${s.state}${s.last_error ? `: ${s.last_error}` : ""}`),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {modes.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label data-ui="project-mode" className="flex items-center gap-2">
            <span data-ui="project-mode-label">Showing</span>
            <select value={mode} onChange={(e) => setPicked(e.target.value)} aria-label="Run mode on the canvas" className="h-[30px] min-w-28 bg-fill px-2 text-[13px] text-ink outline-none">
              {modes.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div data-ui="flow-canvas" className="min-h-[460px] w-full flex-1">
        {graph.nodes.length === 0 ? (
          <p className="m-0 p-6 text-[14px] text-ink-3">Nothing to draw yet: add repos or a run mode to the project&apos;s file.</p>
        ) : (
          <ReactFlow
            key={mode} // a new mode is a new drawing: fit it again
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }}
            minZoom={0.3}
            maxZoom={1.6}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesFocusable={false}
            proOptions={{ hideAttribution: true }}
            onNodeClick={(_, n) => onOpen(n.data.kind === "repo" ? "code" : "run")}
            aria-label={`Canvas of ${project.name}`}
          >
            <Controls showInteractive={false} position="bottom-right" />
            <Panel position="top-right">
              <ul aria-label="Legend" data-ui="flow-legend" className="m-0 flex list-none flex-nowrap gap-x-3 p-0">
                <li data-kind="after">starts after</li>
              </ul>
            </Panel>
          </ReactFlow>
        )}
      </div>

      {problems.length > 0 && (
        <ul aria-label="Needs a look" data-ui="db-warnings" className="m-0 flex list-none flex-col gap-1.5 p-3">
          {problems.map((p, i) => (
            <li key={i} className="truncate text-[13px] text-ink-2" title={p}>
              {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
