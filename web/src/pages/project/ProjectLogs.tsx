import { useCallback, useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router";

import type { LogQuery } from "../../lib/log-query";
import type { RunStatus, WorkspaceDetail } from "../../lib/types";
import { LogsView, paramsOfQuery, queryOfParams } from "../LogsPage";
import { defaultMode } from "./ProjectHeader";

/** One stack's view, its filters read from the address and written back to it. */
function AddressedLogs({ workspace, stack, sample, selectors }: Readonly<{ workspace: string; stack: string; sample: boolean; selectors: ReactNode }>) {
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => queryOfParams(params), [params]);
  const setQuery = useCallback((q: LogQuery) => setParams(paramsOfQuery({ tab: "logs", stack }, q), { replace: true }), [setParams, stack]);
  return <LogsView workspace={workspace} stack={stack} sample={sample} query={query} onQuery={setQuery} selectors={selectors} />;
}

/**
 * A project's Logs tab: the stream of one stack (the one running, by default) with its filters,
 * histogram and errors. The stack and the filters are in the address (?tab=logs&stack=…), so a
 * view can be bookmarked and shared.
 */
export function ProjectLogs({ project, runs }: Readonly<{ project: WorkspaceDetail; runs: RunStatus[] }>) {
  const [params, setParams] = useSearchParams();
  const modes = project.stacks.map((s) => s.name);
  const asked = params.get("stack");
  const stack = asked && modes.includes(asked) ? asked : defaultMode(modes, runs.filter((r) => r.workspace === project.id));
  if (!stack) return null;

  const selectors = (
    <>
      <label className="sr-only" htmlFor="project-logs-stack">
        Stack
      </label>
      <select
        id="project-logs-stack"
        value={stack}
        onChange={(e) => setParams(paramsOfQuery({ tab: "logs", stack: e.target.value }, {}), { replace: true })}
        className="h-[34px] min-w-28 bg-fill px-2 text-[13px] text-ink outline-none"
      >
        {modes.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </>
  );

  return <AddressedLogs key={`${project.id}/${stack}`} workspace={project.id} stack={stack} sample={project.source === "example"} selectors={selectors} />;
}
