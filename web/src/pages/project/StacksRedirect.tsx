import { Navigate, useSearchParams } from "react-router";

import { pickProject, useCurrentProject } from "../../lib/current-project";
import { useWorkspaces } from "../../lib/queries";

/** The old Stacks address: stacks live on a project's Run tab now, so old links go there. */
export function StacksRedirect() {
  const [params] = useSearchParams();
  const current = useCurrentProject((s) => s.id);
  const workspaces = useWorkspaces();
  const asked = params.get("workspace");
  if (!asked && workspaces.isPending) return null;
  const id = pickProject(asked, current, (workspaces.data ?? []).map((w) => w.id), undefined);
  return <Navigate to={id ? `/workspaces/${encodeURIComponent(id)}?tab=run` : "/workspaces"} replace />;
}
