import { Navigate, useSearchParams } from "react-router";

import { pickProject, useCurrentProject } from "../../lib/current-project";
import { useWorkspaces } from "../../lib/queries";

/**
 * The old Stacks, Logs and Images addresses: those are tabs of a project now. The link goes to
 * the project in ?workspace=, else the current one, and keeps the rest (stack, filters).
 */
export function OldPageRedirect({ tab }: Readonly<{ tab: "run" | "logs" | "images" }>) {
  const [params] = useSearchParams();
  const current = useCurrentProject((s) => s.id);
  const workspaces = useWorkspaces();
  const asked = params.get("workspace");
  if (!asked && workspaces.isPending) return null;
  const id = pickProject(asked, current, (workspaces.data ?? []).map((w) => w.id), undefined);
  if (!id) return <Navigate to="/workspaces" replace />;
  const rest = new URLSearchParams(params);
  rest.delete("workspace");
  rest.set("tab", tab);
  return <Navigate to={`/workspaces/${encodeURIComponent(id)}?${rest}`} replace />;
}
