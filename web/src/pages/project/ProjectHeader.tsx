import type { RunStatus, WorkspaceDetail } from "../../lib/types";

export { vscodeFolder } from "./vscode-links";

/** The run mode to act on: the one running, else the one picked in the Run menu, else the file's default, else the first. */
export function defaultMode(stacks: string[], runs: RunStatus[], preferred?: string, picked?: string): string | undefined {
  const valid = (m?: string) => (m && stacks.includes(m) ? m : undefined);
  return stacks.find((s) => runs.some((r) => r.stack === s && r.state !== "stopped")) ?? valid(picked) ?? valid(preferred) ?? stacks[0];
}

/** The project's name is in the breadcrumb, so the page title is there for screen readers only. */
export function ProjectHeader({ project }: Readonly<{ project: WorkspaceDetail }>) {
  return <h1 className="sr-only">{project.name}</h1>;
}
