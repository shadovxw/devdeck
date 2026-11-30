import { Plus } from "lucide-react";
import { useState } from "react";

import { QuietEmpty } from "../../design/EmptyState";
import type { RunStatus, WorkspaceDetail } from "../../lib/types";
import { useNow } from "../../lib/use-now";
import { StackEditor, stackTemplate } from "../StackEditor";
import { startButton } from "./stack-buttons";
import { StackCard } from "./StackCard";

const SAMPLE_WHY = "Example projects can’t be changed. Add your own project to add stacks.";

/** A project's Run tab: its stacks, each with its start order and services, and adding a new one. */
export function ProjectRun({ project, runs }: Readonly<{ project: WorkspaceDetail; runs: RunStatus[] }>) {
  const [adding, setAdding] = useState(false);
  const mine = runs.filter((r) => r.workspace === project.id);
  const now = useNow(mine.length > 0);
  const sample = project.source === "example";
  const count = project.stacks.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[13px] text-ink-3">
          {count} stack{count === 1 ? "" : "s"}
        </span>
        <button type="button" onClick={() => setAdding(true)} disabled={sample} title={sample ? SAMPLE_WHY : "Add a stack to this project"} className={`${startButton} ms-auto`}>
          <Plus size={16} aria-hidden />
          Add stack
        </button>
      </div>

      {count === 0 && <QuietEmpty line="No stacks yet · add one to run this project" />}
      {project.stacks.map((s, i) => (
        <StackCard key={s.name} workspace={project} stack={s} run={mine.find((r) => r.stack === s.name)} now={now} index={i} />
      ))}

      {adding && <StackEditor workspace={project.id} template={stackTemplate(project.workspace?.repos?.[0]?.id)} onClose={() => setAdding(false)} />}
    </div>
  );
}
