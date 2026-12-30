import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { QuietEmpty } from "@/components/ui/quiet-empty";
import type { RunStatus, WorkspaceDetail } from "../../lib/types";
import { useNow } from "../../lib/use-now";
import { StackEditor, stackTemplate } from "../StackEditor";
import { StackCard } from "./StackCard";

const SAMPLE_WHY = "Example projects can’t be changed. Add your own project to add run modes.";

/** A project's Run tab: its stacks, each with its start order and services, and adding a new one. */
export function ProjectRun({ project, runs }: Readonly<{ project: WorkspaceDetail; runs: RunStatus[] }>) {
  const [adding, setAdding] = useState(false);
  const mine = runs.filter((r) => r.workspace === project.id);
  const now = useNow(mine.length > 0);
  const sample = project.source === "example";
  const count = project.stacks.length;

  return (
    <div className="flex flex-col gap-4">
      {count === 0 ? (
        <QuietEmpty
          line={sample ? "This example has no run modes" : "No run modes yet · add one to run this project"}
          action={sample ? undefined : { label: "Add run mode", onClick: () => setAdding(true) }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-ink-3">
            {count} run mode{count === 1 ? "" : "s"}
          </span>
          <Button variant="secondary" onClick={() => setAdding(true)} disabled={sample} title={sample ? SAMPLE_WHY : "Add a run mode to this project"} className="ms-auto">
            <Plus size={16} aria-hidden />
            Add run mode
          </Button>
        </div>
      )}
      {project.stacks.map((s, i) => (
        <StackCard key={s.name} workspace={project} stack={s} run={mine.find((r) => r.stack === s.name)} now={now} index={i} />
      ))}

      {adding && <StackEditor workspace={project.id} taken={project.stacks.map((s) => s.name)} template={stackTemplate(project.workspace?.repos?.[0]?.id)} onClose={() => setAdding(false)} />}
    </div>
  );
}
