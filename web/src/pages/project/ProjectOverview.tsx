import "@xyflow/react/dist/base.css";

import { Controls, Handle, MarkerType, Panel, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Box, FolderGit2, Play, RotateCw, Square } from "lucide-react";
import { useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useGitRepos } from "../../lib/git";
import { layoutGraph, projectGraph, type GraphNode } from "../../lib/project-graph";
import { useRestartService, useStartService, useStopService } from "../../lib/queries";
import { PAUSED_TITLE } from "../../lib/server-link";
import { startable, stoppable } from "../../lib/service-state";
import type { RunStatus, ServiceState, WorkspaceDetail } from "../../lib/types";
import { useWritesPaused } from "../../lib/use-server-link";
import { defaultMode } from "./ProjectHeader";

/** Which tab a click on a node opens. */
export type OverviewTarget = "code" | "run";

const ICON = { repo: FolderGit2, service: Box } as const;

/** What a node's buttons do to the services it runs. */
export type NodeAction = "start" | "stop" | "restart";

/** The node's buttons need a running stack: without one the service endpoints answer "not running". */
export type Controls = { running: boolean; busy: string | undefined; act: (node: GraphNode, action: NodeAction) => void };

type CardData = GraphNode & { controls: Controls };
type CardNode = Node<CardData, "card">;

const nodeButton = buttonVariants({ variant: "ghost", size: "icon-sm" });

const is = (list: ServiceState[], state: string) => list.includes(state as ServiceState);

export function NodeActions({ node, controls }: Readonly<{ node: GraphNode; controls: Controls }>) {
  const paused = useWritesPaused();
  const { services } = node;
  if (services.length === 0) return null;

  const busy = controls.busy === node.id;
  const off = !controls.running || paused || busy;
  const why = paused ? PAUSED_TITLE : controls.running ? undefined : "Start the stack first";
  // One toggle: Stop while anything runs, Start once nothing does. A failed one in a mixed repo is retried by Restart.
  const stopping = services.some((s) => is(stoppable, s.state));
  const canToggle = stopping || services.some((s) => is(startable, s.state));
  const canRestart = services.some((s) => !s.compose);
  const toggle = stopping ? "stop" : "start";
  // The canvas pans and opens a tab on click; a button must do neither.
  const on = (action: NodeAction) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    controls.act(node, action);
  };
  return (
    <span data-ui="flow-actions" className="nodrag nopan">
      <button type="button" onClick={on(toggle)} disabled={off || !canToggle} title={why ?? (stopping ? "Stop it and leave it stopped" : "Start it")} aria-label={`${stopping ? "Stop" : "Start"} ${node.label}`} className={nodeButton}>
        {stopping ? <Square size={12} fill="currentColor" aria-hidden /> : <Play size={12} fill="currentColor" aria-hidden />}
      </button>
      {canRestart && (
        <button type="button" onClick={on("restart")} disabled={off} title={why ?? "Restart only this"} aria-label={`Restart ${node.label}`} className={nodeButton}>
          <RotateCw size={13} className={busy && !paused ? "animate-spin" : undefined} aria-hidden />
        </button>
      )}
    </span>
  );
}

function Card({ data }: NodeProps<CardNode>) {
  const Icon = ICON[data.kind];
  return (
    <div data-ui="flow-node" data-kind={data.kind} data-tone={data.tone} className="flex h-full w-full items-center gap-3 px-3">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Icon size={16} aria-hidden data-ui="flow-icon" className="shrink-0" />
      <div className="flex min-w-0 flex-col">
        <span data-ui="flow-kind">{data.kind}</span>
        <b className="truncate text-base text-ink">{data.label}</b>
        {data.sub && <span className="truncate font-mono text-label text-ink-3">{data.sub}</span>}
      </div>
      <span data-ui="flow-dot" aria-hidden className="ms-auto shrink-0" />
      <NodeActions node={data} controls={data.controls} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { card: Card };

/**
 * A project's Overview (dev-plans/2026-11-22-projects §4.3, PJ8): how one run mode starts, as a
 * canvas read left to right in start order. Two kinds of node (repo, service), a line for
 * "starts after", and live state on every node. A click opens the tab about that node.
 * Each node that runs something has Stop/Start and Restart for just that node's services, so one
 * repo can be restarted after a change without touching the rest of the stack. Editing the file
 * from the canvas comes with project.yaml (PJ9).
 */
export function ProjectOverview({ project, runs, onOpen }: Readonly<{ project: WorkspaceDetail; runs: RunStatus[]; onOpen: (tab: OverviewTarget) => void }>) {
  const modes = project.stacks.map((s) => s.name);
  const mine = runs.filter((r) => r.workspace === project.id);
  const [picked, setPicked] = useState<string>();
  const mode = picked && modes.includes(picked) ? picked : defaultMode(modes, mine, project.default_mode);
  const run = mine.find((r) => r.stack === mode);
  const running = run !== undefined && run.state !== "stopped";
  const git = useGitRepos();

  // Start, stop or restart only one node's services, never the whole stack.
  const [busy, setBusy] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const start = useStartService();
  const stop = useStopService();
  const restart = useRestartService();
  const act = async (node: GraphNode, action: NodeAction) => {
    if (!mode) return;
    const send = { start: start.mutateAsync, stop: stop.mutateAsync, restart: restart.mutateAsync }[action];
    const wanted = {
      start: (s: GraphNode["services"][number]) => is(startable, s.state),
      stop: (s: GraphNode["services"][number]) => is(stoppable, s.state),
      restart: (s: GraphNode["services"][number]) => !s.compose,
    }[action];
    setBusy(node.id);
    setFailure(undefined);
    try {
      await Promise.all(node.services.filter(wanted).map((s) => send({ workspace: project.id, stack: mode, service: s.id })));
    } catch (e) {
      setFailure(e instanceof Error ? e.message : `${node.label} couldn't be ${action}ed`);
    } finally {
      setBusy(undefined);
    }
  };
  const controls: Controls = { running, busy, act: (n, a) => void act(n, a) };

  // A few dozen nodes at most, so building and laying out on each render is cheap (and React Compiler memoizes it).
  const graph = projectGraph(project, mode, run, (git.data ?? []).filter((g) => g.workspace === project.id));
  const at = layoutGraph(graph);

  const nodes: CardNode[] = graph.nodes.map((n) => ({
    id: n.id,
    type: "card",
    data: { ...n, controls },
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
    ...(failure ? [failure] : []),
    ...project.issues.filter((i) => i.severity === "error").map((i) => i.message),
    ...(run?.services ?? []).filter((s) => s.state === "failed" || s.state === "blocked").map((s) => `${s.id} ${s.state}${s.last_error ? `: ${s.last_error}` : ""}`),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {modes.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label data-ui="project-mode" className="flex items-center gap-2">
            <span data-ui="project-mode-label">Showing</span>
            <NativeSelect value={mode} onChange={(e) => setPicked(e.target.value)} aria-label="Run mode on the canvas" wrapperClassName="min-w-28">
              {modes.map((m) => (
                <NativeSelectOption key={m} value={m}>
                  {m}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
      )}

      <div data-ui="flow-canvas" className="min-h-[460px] w-full flex-1">
        {graph.nodes.length === 0 ? (
          <p className="m-0 p-6 text-base text-ink-3">Nothing to draw yet: add repos or a run mode to the project&apos;s file.</p>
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
            <li key={i} className="truncate text-base text-ink-2" title={p}>
              {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
