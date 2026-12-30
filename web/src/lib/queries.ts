import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { api, ApiError } from "./api";
import { mergeRun } from "./runs";
import { backoffMs, useServerLink } from "./server-link";
import { useSocketStatus, useTopicHandler } from "./socket";
import type { DoctorReport, FoundRepo, Health, Plugin, RunStatus, ScanResult, StackSaved, Validation, WorkspaceDetail, WorkspaceSummary } from "./types";

export const keys = {
  health: ["health"] as const,
  plugins: ["plugins"] as const,
  workspaces: ["workspaces"] as const,
  workspace: (id: string) => ["workspaces", id] as const,
  runs: ["runs"] as const,
};

/**
 * Polls the server and records each answer or failure in the server link (lib/server-link.ts)
 * as it happens. While it is unreachable it checks again with back-off (1s, 2s, 4s… up to 15s),
 * so the splash and the reconnecting strip recover by themselves.
 */
export function useHealth() {
  return useQuery({
    queryKey: keys.health,
    queryFn: async ({ signal }) => {
      try {
        const health = await api.get<Health>("/health", signal);
        useServerLink.getState().answered();
        return health;
      } catch (err) {
        if (!signal.aborted) useServerLink.getState().failed();
        throw err;
      }
    },
    retry: false,
    refetchInterval: (query) => (query.state.status === "error" ? Math.max(backoffMs(useServerLink.getState().failures), 1_000) : 30_000),
  });
}

export function usePlugins() {
  return useQuery({
    queryKey: keys.plugins,
    queryFn: ({ signal }) => api.get<Plugin[]>("/plugins", signal),
  });
}

/** Re-runs one plugin's check and patches it into the cached list. */
export function useCheckPlugin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Plugin>(`/plugins/${encodeURIComponent(id)}/check`),
    onSuccess: (updated) => {
      qc.setQueryData<Plugin[]>(keys.plugins, (list) => list?.map((p) => (p.id === updated.id ? updated : p)));
    },
  });
}

export function useWorkspaces() {
  return useQuery({
    queryKey: keys.workspaces,
    queryFn: ({ signal }) => api.get<WorkspaceSummary[]>("/workspaces", signal),
  });
}

export function useWorkspace(id: string | undefined) {
  return useQuery({
    queryKey: keys.workspace(id ?? ""),
    queryFn: ({ signal }) => api.get<WorkspaceDetail>(`/workspaces/${encodeURIComponent(id ?? "")}`, signal),
    enabled: Boolean(id),
  });
}

/**
 * Opens the system's folder dialog on this computer and resolves with the chosen
 * folder, or undefined when the dialog was closed without choosing one.
 */
export function usePickFolder() {
  return useMutation({ mutationFn: () => api.post<{ path: string } | undefined>("/system/pick-folder") });
}

/** Looks at a folder of repositories and drafts a workspace. Saves nothing. */
export function useScanFolder() {
  return useMutation({ mutationFn: (root: string) => api.post<ScanResult>("/workspaces/scan", { root }) });
}

/** Checks workspace YAML as it is typed. An empty draft is not checked. */
export function useValidateWorkspace(yaml: string) {
  return useQuery({
    queryKey: ["workspaces", "validate", yaml],
    queryFn: ({ signal }) => api.post<Validation>("/workspaces/validate", { kind: "workspace", yaml }, signal),
    enabled: yaml.trim() !== "",
    placeholderData: (previous) => previous,
  });
}

/** The text of workspace.yaml, for the editor. */
export function useWorkspaceYaml(id: string | undefined) {
  return useQuery({
    queryKey: ["workspaces", "yaml", id ?? ""],
    queryFn: ({ signal }) => api.get<{ yaml: string }>(`/workspaces/${encodeURIComponent(id ?? "")}/file`, signal),
    enabled: Boolean(id),
    // the editor holds its own copy while the person types: don't replace it from under them
    staleTime: Infinity,
    gcTime: 0,
  });
}

/** Saves new text over one of the user's own workspace.yaml files. It is checked first; the name can't change. */
export function useUpdateWorkspace(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (yaml: string) => api.put<WorkspaceSummary>(`/workspaces/${encodeURIComponent(id)}`, { yaml }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.workspace(id) });
      void qc.invalidateQueries({ queryKey: ["images"] });
      return qc.invalidateQueries({ queryKey: keys.workspaces });
    },
  });
}

/** Deletes one of the user's own workspaces. Its files move to a trash folder; the repositories are untouched. */
export function useDeleteWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/workspaces/${encodeURIComponent(id)}`),
    onSuccess: (_none, id) => {
      qc.removeQueries({ queryKey: keys.workspace(id) });
      return qc.invalidateQueries({ queryKey: keys.workspaces });
    },
  });
}

export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    /** stack is the project's first run mode, saved with it; "" for none. */
    mutationFn: ({ yaml, stack }: { yaml: string; stack: string }) => api.post<WorkspaceSummary>("/workspaces", stack ? { yaml, stack } : { yaml }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  });
}

/**
 * Makes devdeck's sample project (internal/demo) and starts it. When it can't start, the project is
 * still there to open, so why it can't comes back as `refused` instead of failing the whole thing.
 */
export function useDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<{ id: string; refused?: ApiError }> => {
      const { id } = await api.post<WorkspaceSummary>("/workspaces/demo");
      try {
        const run = await api.post<RunStatus>(`${stackUrl({ workspace: id, stack: "dev" })}/start`);
        qc.setQueryData<RunStatus[]>(keys.runs, (list) => mergeRun(list, run));
      } catch (e) {
        if (!(e instanceof ApiError)) throw e;
        if (e.status !== 409) return { id, refused: e }; // 409: it is running already
      }
      return { id };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  });
}

/**
 * Checks the machine for a workspace, or for one of its stacks. Slow, so on demand; `every` (ms)
 * re-checks in the background, for the sidebar's Health dot (app/nav-status.ts). An empty workspace
 * checks what every project needs, for when there is none yet.
 */
export function useDoctor(workspace: string | undefined, stack: string | undefined, every?: number) {
  const query = new URLSearchParams();
  if (workspace) query.set("workspace", workspace);
  if (stack) query.set("stack", stack);
  return useQuery({
    queryKey: ["doctor", workspace ?? "", stack ?? ""],
    queryFn: ({ signal }) => api.get<DoctorReport>(workspace ? `/doctor?${query}` : "/doctor", signal),
    enabled: workspace !== undefined,
    refetchOnWindowFocus: false,
    refetchInterval: every,
    retry: false,
  });
}

/** Makes the fix a check offers, then checks again. The values may be secrets: they are only sent. */
export function useFix(workspace: string, stack: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { check: string; values: Record<string, string> }) => api.post<void>("/doctor/fix", { workspace, stack, confirm: true, ...v }),
    // after a failure too: something may have changed, or the check may be fine by now
    onSettled: () => qc.invalidateQueries({ queryKey: ["doctor"] }),
    gcTime: 0,
  });
}

/**
 * The stacks devdeck has started, kept current by the live "stacks.*" updates.
 * When the socket reconnects the list is fetched again, in case updates were missed.
 */
export function useRuns() {
  const qc = useQueryClient();
  const socket = useSocketStatus();
  const query = useQuery({
    queryKey: keys.runs,
    queryFn: ({ signal }) => api.get<RunStatus[]>("/runs", signal),
  });
  useTopicHandler<RunStatus>("stacks.*", (run) => {
    qc.setQueryData<RunStatus[]>(keys.runs, (list) => mergeRun(list, run));
  });
  useEffect(() => {
    if (socket === "open") void qc.invalidateQueries({ queryKey: keys.runs });
  }, [socket, qc]);
  return query;
}

type StackRef = { workspace: string; stack: string };

const stackUrl = ({ workspace, stack }: StackRef) => `/workspaces/${encodeURIComponent(workspace)}/stacks/${encodeURIComponent(stack)}`;

/** Checks the machine, then starts the stack in the background. A refusal carries the Doctor report. */
export function useStartStack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ref: StackRef) => api.post<RunStatus>(`${stackUrl(ref)}/start`),
    onSuccess: (run) => qc.setQueryData<RunStatus[]>(keys.runs, (list) => mergeRun(list, run)),
  });
}

export function useStopStack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ref: StackRef) => api.post<void>(`${stackUrl(ref)}/stop`),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.runs }),
  });
}

/** Stops one service (or compose file) of a running stack and leaves it stopped. */
export function useStopService() {
  return useMutation({
    mutationFn: (ref: StackRef & { service: string }) => api.post<void>(`${stackUrl(ref)}/services/${encodeURIComponent(ref.service)}/stop`),
  });
}

/** Starts a service (or compose file) that was stopped, failed, or never got to start. */
export function useStartService() {
  return useMutation({
    mutationFn: (ref: StackRef & { service: string }) => api.post<void>(`${stackUrl(ref)}/services/${encodeURIComponent(ref.service)}/start`),
  });
}

export function useRestartService() {
  return useMutation({
    mutationFn: (ref: StackRef & { service: string }) => api.post<void>(`${stackUrl(ref)}/services/${encodeURIComponent(ref.service)}/restart`),
  });
}

// ---- a stack's file: add, read, change, delete --------------------------------

/** Checks a stack's YAML as it is typed, against the workspace's repos. An empty draft is not checked. */
export function useValidateStack(workspace: string, yaml: string) {
  return useQuery({
    queryKey: ["workspaces", "validate-stack", workspace, yaml],
    queryFn: ({ signal }) => api.post<Validation>("/workspaces/validate", { kind: "stack", yaml, workspace_id: workspace }, signal),
    enabled: yaml.trim() !== "",
    placeholderData: (previous) => previous,
  });
}

/** How the project's repos could run, for the Add stack form. Looked at afresh each time it opens, and not while it is open. */
export function useFoundIn(workspace: string, enabled: boolean) {
  return useQuery({
    queryKey: ["found", workspace],
    queryFn: ({ signal }) => api.get<FoundRepo[]>(`/workspaces/${encodeURIComponent(workspace)}/found`, signal),
    enabled,
    staleTime: Infinity,
    gcTime: 0,
  });
}

/** The text of a stack's file, for the editor. Read fresh each time the editor opens. */
export function useStackFile(workspace: string, stack: string | undefined) {
  return useQuery({
    queryKey: ["stack-file", workspace, stack ?? ""],
    queryFn: ({ signal }) => api.get<{ yaml: string }>(`${stackUrl({ workspace, stack: stack ?? "" })}/file`, signal),
    enabled: Boolean(stack),
    gcTime: 0,
  });
}

/** After a stack file changes, the workspace's stack list and counts are stale. */
function refreshWorkspace(qc: ReturnType<typeof useQueryClient>, workspace: string) {
  return Promise.all([qc.invalidateQueries({ queryKey: keys.workspace(workspace) }), qc.invalidateQueries({ queryKey: keys.workspaces })]);
}

/** Saves a new stack. The name inside the YAML decides the file name. */
export function useCreateStack(workspace: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (yaml: string) => api.post<StackSaved>(`/workspaces/${encodeURIComponent(workspace)}/stacks`, { yaml }),
    onSuccess: () => refreshWorkspace(qc, workspace),
  });
}

/** Replaces a stack's file. The name inside must stay the same. */
export function useUpdateStack(workspace: string, stack: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (yaml: string) => api.put<StackSaved>(stackUrl({ workspace, stack }), { yaml }),
    onSuccess: () => refreshWorkspace(qc, workspace),
  });
}

/** Moves a stack's file to the workspace's trash folder. */
export function useDeleteStack(workspace: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (stack: string) => api.delete<void>(stackUrl({ workspace, stack })),
    onSuccess: () => refreshWorkspace(qc, workspace),
  });
}
