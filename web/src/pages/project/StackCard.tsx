import { FileText, Pencil, Play, RotateCw, Square, Stethoscope, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { BootSequence } from "../../design/BootSequence";
import { quietButton } from "../../design/buttons";
import { CheckRow } from "../../design/CheckRow";
import { ServiceStateMark } from "../../design/ServiceStateMark";
import { ApiError } from "../../lib/api";
import { stagger } from "../../lib/motion";
import { useDeleteStack, useRestartService, useStartService, useStartStack, useStopService, useStopStack } from "../../lib/queries";
import { formatUptime, isComposeId, serviceLabel } from "../../lib/runs";
import { PAUSED_TITLE } from "../../lib/server-link";
import { startable, stoppable } from "../../lib/service-state";
import type { DoctorReport, RunState, RunStatus, ServiceState, StackDef, WorkspaceDetail } from "../../lib/types";
import { useWritesPaused } from "../../lib/use-server-link";
import { StackEditor } from "../StackEditor";
import { StackLogs } from "../StackLogs";
import { startButton, stopButton } from "./stack-buttons";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** How a whole stack is shown: the same shapes as a service. */
const runLook: Record<RunState | "none", { state: ServiceState; text: string }> = {
  none: { state: "stopped", text: "Stopped" },
  starting: { state: "starting", text: "Starting" },
  running: { state: "ready", text: "Running" },
  degraded: { state: "blocked", text: "Needs attention" },
  stopping: { state: "stopping", text: "Stopping" },
  stopped: { state: "stopped", text: "Stopped" },
};

/** A refused start carries the Doctor report: pick it out of the error. */
function refusalReport(error: unknown): DoctorReport | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const report = (error.data as { report?: DoctorReport } | undefined)?.report;
  return Array.isArray(report?.checks) ? report : undefined;
}

function StartProblem({ error, workspace, stack }: { error: Error; workspace: string; stack: string }) {
  const failed = refusalReport(error)?.checks.filter((c) => c.status === "fail") ?? [];
  return (
    <div role="alert" className="mx-4 mb-3 rounded-ctl bg-inset py-3">
      <p className="m-0 px-4 text-base text-critical">{error.message}</p>
      {failed.length > 0 && (
        <ul className="m-0 mt-1 list-none p-0">
          {failed.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </ul>
      )}
      <p className="m-0 mt-2 px-4 text-base">
        <Link viewTransition to={`/doctor?workspace=${encodeURIComponent(workspace)}&stack=${encodeURIComponent(stack)}`} className="text-accent hover:underline">
          Open Doctor for this stack
        </Link>
      </p>
    </div>
  );
}

type Controls = {
  onRestart: (service: string) => void;
  onStart: (service: string) => void;
  onStop: (service: string) => void;
  /** The service an action is being sent for, if any. */
  busy: string | undefined;
};

function ServiceRows({ run, now, controls }: { run: RunStatus; now: number; controls: Controls }) {
  return (
    <div className="overflow-x-auto px-4">
      <Table aria-label={`Services of ${run.stack}`}>
        <TableHeader>
          <TableRow>
            <TableHead>State</TableHead>
            <TableHead>Service</TableHead>
            <TableHead>Port</TableHead>
            <TableHead className="whitespace-nowrap">Up for</TableHead>
            <TableHead>Restarts</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {run.services.map((s) => (
            <ServiceRow key={s.id} service={s} now={now} controls={controls} logsTo={`/workspaces/${encodeURIComponent(run.workspace)}?tab=logs&stack=${encodeURIComponent(run.stack)}&service=${encodeURIComponent(s.id)}`} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const rowButton = buttonVariants({ variant: "ghost", size: "icon-sm" });

function ServiceRow({ service: s, now, controls, logsTo }: { service: RunStatus["services"][number]; now: number; controls: Controls; logsTo: string }) {
  const isCompose = s.kind === "compose" || isComposeId(s.id);
  const paused = useWritesPaused();
  const busy = controls.busy === s.id || paused;
  const name = serviceLabel(s.id);
  const upFor = s.state === "ready" && s.ready_at ? formatUptime(now - Date.parse(s.ready_at)) : "";
  return (
    <>
      <TableRow>
        <TableCell className="whitespace-nowrap">
          <ServiceStateMark state={s.state} />
        </TableCell>
        <TableCell className="font-medium">
          {name}
          {s.optional && <span className="ms-2 text-sm font-normal text-ink-3">optional</span>}
        </TableCell>
        <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums text-ink-2">{s.ports?.length ? s.ports.join(", ") : (s.port ?? "")}</TableCell>
        <TableCell className="whitespace-nowrap tabular-nums text-ink-2">{upFor}</TableCell>
        <TableCell className="tabular-nums text-ink-2">{s.restarts > 0 ? s.restarts : ""}</TableCell>
        <TableCell className="text-end">
          <span className="inline-flex items-center gap-1">
            {!isCompose && (
              <Link viewTransition to={logsTo} title="Open this service’s logs" aria-label={`Logs of ${name}`} className={rowButton}>
                <FileText size={14} aria-hidden />
              </Link>
            )}
            <button
              type="button"
              onClick={() => controls.onStop(s.id)}
              disabled={busy || !stoppable.includes(s.state)}
              title={paused ? PAUSED_TITLE : "Stop it and leave it stopped"}
              aria-label={`Stop ${name}`}
              className={rowButton}
            >
              <Square size={13} fill="currentColor" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => controls.onStart(s.id)}
              disabled={busy || !startable.includes(s.state)}
              title={paused ? PAUSED_TITLE : "Start it"}
              aria-label={`Start ${name}`}
              className={rowButton}
            >
              <Play size={13} fill="currentColor" aria-hidden />
            </button>
            {!isCompose && (
              <button
                type="button"
                onClick={() => controls.onRestart(s.id)}
                disabled={busy}
                title={paused ? PAUSED_TITLE : s.state === "failed" || s.state === "blocked" ? "Try again" : "Restart"}
                aria-label={`Restart ${name}`}
                className={rowButton}
              >
                <RotateCw size={15} className={busy && !paused ? "animate-spin" : undefined} aria-hidden />
              </button>
            )}
          </span>
        </TableCell>
      </TableRow>
      {s.last_error && (
        <TableRow>
          <TableCell />
          <TableCell colSpan={5} className="break-words px-4 pb-3 text-sm text-ink-3">
            {s.last_error}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

export function StackCard({ workspace, stack, run, now, index }: { workspace: WorkspaceDetail; stack: StackDef; run?: RunStatus; now: number; index: number }) {
  const start = useStartStack();
  const stop = useStopStack();
  const restart = useRestartService();
  const startService = useStartService();
  const stopService = useStopService();
  const del = useDeleteStack(workspace.id);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  const sample = workspace.source === "example";
  const broken = workspace.errors > 0;
  const blockedWhy = sample
    ? "Sample workspaces can’t be started. Add your own workspace to run stacks."
    : broken
      ? "This workspace has errors. Fix them first."
      : undefined;
  const look = runLook[run?.state ?? "none"];
  const ref = { workspace: workspace.id, stack: stack.name };
  const byId = Object.fromEntries((run?.services ?? []).map((s) => [s.id, s]));
  const stopping = run?.state === "stopping" || stop.isPending;
  const paused = useWritesPaused();

  return (
    <section aria-label={`Stack ${stack.name}`} className="enter rounded-sheet bg-surface-2 pb-2" style={stagger(index + 1)}>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-semibold text-ink">
            {stack.name}
            <span className="text-base font-normal">
              <ServiceStateMark state={look.state} text={look.text} />
            </span>
            {run?.state === "running" && <span className="text-sm font-normal tabular-nums text-ink-3">Up {formatUptime(now - Date.parse(run.started_at))}</span>}
          </h2>
          {stack.description && <p className="m-0 mt-0.5 text-sm text-ink-3">{stack.description}</p>}
        </div>

        <Link
          viewTransition
          to={`/doctor?workspace=${encodeURIComponent(workspace.id)}&stack=${encodeURIComponent(stack.name)}`}
          title="Check this machine for the stack"
          aria-label={`Check the machine for ${stack.name}`}
          className={buttonVariants({ variant: "secondary", size: "icon" })}
        >
          <Stethoscope size={17} aria-hidden />
        </Link>
        <button
          type="button"
          onClick={() => setShowLogs((v) => !v)}
          aria-expanded={showLogs}
          title={showLogs ? "Hide the logs" : "Show the logs"}
          aria-label={`Logs of ${stack.name}`}
          className={buttonVariants({ variant: "secondary", size: "icon" })}
        >
          <FileText size={16} aria-hidden />
        </button>
        {!sample && stack.file === "project.yaml" && (
          <Link
            to={`/workspaces/${encodeURIComponent(workspace.id)}/edit`}
            viewTransition
            title="Written in project.yaml: edit it there"
            aria-label={`Edit ${stack.name} in project.yaml`}
            className={buttonVariants({ variant: "secondary", size: "icon" })}
          >
            <Pencil size={16} aria-hidden />
          </Link>
        )}
        {!sample && stack.file !== "project.yaml" && (
          <>
            <button
              type="button"
              onClick={() => setEditing(true)}
              disabled={Boolean(run)}
              title={run ? "Stop the stack before editing it" : "Edit this stack"}
              aria-label={`Edit ${stack.name}`}
              className={buttonVariants({ variant: "secondary", size: "icon" })}
            >
              <Pencil size={16} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={Boolean(run)}
              title={run ? "Stop the stack before deleting it" : "Delete this stack"}
              aria-label={`Delete ${stack.name}`}
              className={buttonVariants({ variant: "secondary", size: "icon" })}
            >
              <Trash2 size={16} aria-hidden />
            </button>
          </>
        )}
        {run ? (
          <button type="button" onClick={() => stop.mutate(ref)} disabled={stopping || paused} title={paused ? PAUSED_TITLE : undefined} className={stopButton}>
            <Square size={14} fill="currentColor" aria-hidden />
            {stopping ? "Stopping…" : "Stop"}
          </button>
        ) : (
          <button type="button" onClick={() => start.mutate(ref)} disabled={start.isPending || Boolean(blockedWhy) || paused} title={paused ? PAUSED_TITLE : blockedWhy} className={startButton}>
            <Play size={14} fill="currentColor" aria-hidden />
            {start.isPending ? "Checking…" : "Start"}
          </button>
        )}
      </div>

      {confirming && (
        <div role="group" aria-label={`Confirm deleting ${stack.name}`} className="mx-4 mb-3 flex flex-col gap-2.5 rounded-ctl bg-inset p-3">
          <p className="m-0 text-base leading-5 text-ink-2">
            Delete “{stack.name}”? Its file moves to a trash folder inside the workspace. Your repositories aren’t touched.
          </p>
          {del.error && (
            <p role="alert" className="m-0 text-base text-critical">
              {del.error.message}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => del.mutate(stack.name, { onSuccess: () => setConfirming(false) })}
              disabled={del.isPending}
              className={buttonVariants({ variant: "destructive" })}
            >
              {del.isPending ? "Deleting…" : "Delete"}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                del.reset();
              }}
              disabled={del.isPending}
              className={quietButton}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {editing && <StackEditor workspace={workspace.id} stack={stack.name} template="" onClose={() => setEditing(false)} />}

      {start.error && !run && <StartProblem error={start.error} workspace={workspace.id} stack={stack.name} />}
      {stop.error && (
        <p role="alert" className="m-0 px-4 pb-3 text-base text-critical">
          {stop.error.message}
        </p>
      )}
      {(restart.error ?? startService.error ?? stopService.error) && (
        <p role="alert" className="m-0 px-4 pb-3 text-base text-critical">
          {(restart.error ?? startService.error ?? stopService.error)?.message}
        </p>
      )}

      <div className="px-4 pb-3 pt-1">
        <BootSequence stack={stack} services={byId} />
      </div>

      {showLogs && <StackLogs workspace={workspace.id} stack={stack.name} canControl={!sample} />}

      {run && (
        <ServiceRows
          run={run}
          now={now}
          controls={{
            onRestart: (service) => restart.mutate({ ...ref, service }),
            onStart: (service) => startService.mutate({ ...ref, service }),
            onStop: (service) => stopService.mutate({ ...ref, service }),
            busy: [restart, startService, stopService].find((m) => m.isPending)?.variables?.service,
          }}
        />
      )}
    </section>
  );
}
