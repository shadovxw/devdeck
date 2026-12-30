import { useEffect } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Code2, Container, Database, LayoutDashboard, Play, ScrollText, Settings as SettingsIcon, Square, SquareTerminal, TriangleAlert } from "lucide-react";

import { FloatingDock, type DockItem } from "@/components/ui/floating-dock";
import { useStartStack, useStopStack } from "../../lib/queries";
import { failedChecks } from "../../lib/refusal";
import { PAUSED_TITLE } from "../../lib/server-link";
import type { RunStatus, WorkspaceDetail } from "../../lib/types";
import { useRunMode } from "../../lib/run-mode";
import { useWritesPaused } from "../../lib/use-server-link";
import { defaultMode } from "./ProjectHeader";
import { StartRefused } from "./StartRefused";

export type DockTab = "overview" | "code" | "run" | "databases" | "logs" | "images" | "scripts" | "problems" | "settings";

const icon = { size: 18, "aria-hidden": true } as const;

/**
 * The project's icons in the top bar. All are tabs except the play icon: it is not a page, it runs the
 * project's stack (the one running, else the file's default, else the first) and becomes a stop icon,
 * lit green, while it runs. With no stack there is nothing to run yet, so it is a tab: the Run tab,
 * where one is added. A refused start says why, in a toast.
 */
export function ProjectDock({ project, runs, tab, onChange }: Readonly<{ project: WorkspaceDetail; runs: RunStatus[]; tab: DockTab; onChange: (tab: DockTab) => void }>) {
  const start = useStartStack();
  const stop = useStopStack();
  const paused = useWritesPaused();
  const mine = runs.filter((r) => r.workspace === project.id);
  const modes = project.stacks.map((s) => s.name);
  const picked = useRunMode((s) => s.picked[project.id]);
  const pick = useRunMode((s) => s.set);
  const mode = defaultMode(modes, mine, project.default_mode, picked);
  const run = mine.find((r) => r.stack === mode && r.state !== "stopped");
  const ref = mode ? { workspace: project.id, stack: mode } : undefined;
  const stopping = run?.state === "stopping" || stop.isPending;
  const blockedWhy = project.source === "example" ? "Example projects can't be started. Add your own project to run it." : undefined;
  const error = start.error ?? stop.error;
  const tried = start.variables?.stack;
  const navigate = useNavigate();
  // A refused start or stop is said once, as a toast, so it does not sit under the icons.
  useEffect(() => {
    if (!error) return;
    const id = "run-error";
    const checks = failedChecks(error);
    if (checks.length === 0 || !tried) {
      toast.error(error.message, { id, description: null, duration: 10_000 });
      return;
    }
    const openHealth = () => {
      toast.dismiss(id);
      void navigate(`/doctor?workspace=${encodeURIComponent(project.id)}&stack=${encodeURIComponent(tried)}`, { viewTransition: true });
    };
    toast.error(`Can’t start ${tried}`, { id, description: <StartRefused checks={checks} onOpenHealth={openHealth} />, duration: 20_000 });
  }, [error, tried, project.id, navigate]);

  const items: DockItem<DockTab>[] = [
    { value: "overview", label: "Overview", icon: <LayoutDashboard {...icon} /> },
    { value: "code", label: "Code", icon: <Code2 {...icon} />, count: project.workspace?.repos?.length ?? 0 },
    ...(ref
      ? [
          {
            value: "run" as const,
            label: run ? (stopping ? "Stopping…" : "Stop") : start.isPending ? "Checking…" : "Run",
            icon: run ? <Square {...icon} size={15} fill="currentColor" /> : <Play {...icon} fill="currentColor" />,
            onPress: () => (run ? stop.mutate(ref) : start.mutate(ref)),
            lit: Boolean(run),
            disabled: run ? stopping || paused : start.isPending || paused || Boolean(blockedWhy),
            hint: paused ? PAUSED_TITLE : blockedWhy,
            menu: modes.length > 1 && mode ? { title: "Run mode", options: modes, value: picked && modes.includes(picked) ? picked : mode, onPick: (m: string) => pick(project.id, m) } : undefined,
          },
        ]
      : [{ value: "run" as const, label: "Set up how it runs", icon: <Play {...icon} /> }]),
    { value: "databases", label: "Databases", icon: <Database {...icon} /> },
    { value: "logs", label: "Logs", icon: <ScrollText {...icon} /> },
    { value: "images", label: "Images", icon: <Container {...icon} /> },
    { value: "scripts", label: "Scripts", icon: <SquareTerminal {...icon} /> },
    { value: "problems", label: "Problems", icon: <TriangleAlert {...icon} />, count: project.issues.length },
    { value: "settings", label: "Settings", icon: <SettingsIcon {...icon} /> },
  ];

  return (
    <FloatingDock label="Project sections" value={tab} onChange={onChange} items={items} />
  );
}
