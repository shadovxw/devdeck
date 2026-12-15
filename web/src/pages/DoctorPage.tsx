import { RotateCw, Stethoscope } from "lucide-react";
import { useSearchParams } from "react-router";

import { navByPath } from "../app/nav";
import { defaultDoctorWorkspace } from "../app/nav-status";
import { CheckRow } from "../design/CheckRow";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "../design/PageHeader";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionLabel } from "../design/SectionLabel";
import { StatusMark } from "../design/StatusMark";
import { ApiError } from "../lib/api";
import { pickProject, useCurrentProject } from "../lib/current-project";
import { stagger } from "../lib/motion";
import { useDoctor, useWorkspace, useWorkspaces } from "../lib/queries";
import type { DoctorCheck, DoctorReport } from "../lib/types";
import { buttonVariants } from "@/components/ui/button";

const GROUPS: Array<{ id: DoctorCheck["group"]; label: string }> = [
  { id: "tools", label: "Tools" },
  { id: "repos", label: "Repos" },
  { id: "stacks", label: "Stacks" },
  { id: "git", label: "Git" },
  { id: "hosts", label: "Remote hosts" },
  { id: "claude", label: "Claude Code" },
];

const select =
  "h-8 max-w-[16rem] rounded-ctl bg-inset px-3 text-base text-ink outline-none " +
  "focus-visible:ring-2 focus-visible:ring-accent";

function Summary({ report }: { report: DoctorReport }) {
  const part = (level: "ok" | "warn" | "fail", n: number, title: string) =>
    n > 0 && (
      <span className="inline-flex items-center gap-1.5 tabular-nums" title={title}>
        <StatusMark level={level} />
        {n}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-4 text-base text-ink-2">
      {part("fail", report.failures, `${report.failures} failed`)}
      {part("warn", report.warnings, `${report.warnings} warning${report.warnings === 1 ? "" : "s"}`)}
      {part("ok", report.passed, `${report.passed} passed`)}
    </span>
  );
}

function Results({ report }: { report: DoctorReport }) {
  return (
    <div>
      {GROUPS.map((g) => {
        const checks = report.checks.filter((c) => c.group === g.id);
        if (checks.length === 0) return null;
        return (
          <section key={g.id} aria-label={g.label} className="pb-2">
            <SectionLabel as="h2" className="pb-2 pt-4">
              {g.label}
            </SectionLabel>
            <ul className="m-0 list-none p-0">
              {checks.map((c) => (
                <CheckRow key={c.id} check={c} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function DoctorPage() {
  const item = navByPath("/doctor");
  const [params, setParams] = useSearchParams();
  const workspaces = useWorkspaces();

  // Default to the first workspace that has no errors, so Doctor has something to check (the sidebar's
  // Health dot checks the same one).
  const list = workspaces.data ?? [];
  const fallback = defaultDoctorWorkspace(list);
  const current = useCurrentProject((s) => s.id);
  // The address, else the current project, else the first that has no errors.
  const workspace = pickProject(params.get("workspace"), current, list.map((w) => w.id), fallback);
  const stack = params.get("stack") ?? undefined;

  const detail = useWorkspace(workspace);
  const doctor = useDoctor(workspace, stack);

  const choose = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  };

  if (workspaces.isSuccess && list.length === 0) {
    return (
      <>
        <PageHeader title={item.label} group={item.group} />
        <EmptyState
          icon={Stethoscope}
          empty={{
            headline: "Add a workspace first",
            text: "Doctor checks your machine for the stacks of a workspace. Add one, then come back.",
            cta: { label: "Add workspace", to: "/workspaces" },
          }}
        />
      </>
    );
  }

  const error = doctor.error instanceof ApiError ? doctor.error.message : doctor.isError ? "The check couldn’t be run." : undefined;

  return (
    <>
      <PageHeader title={item.label} group={item.group} description="Checks your machine for the tools, repositories and stacks of a workspace, and says how to fix what is missing." />

      <Card aria-label="Checks" className="enter mt-4" style={stagger(1)}><CardHeader><CardTitle>Checks</CardTitle></CardHeader>
        <div className="flex flex-wrap items-center gap-3 pb-3">
          <label className="sr-only" htmlFor="doctor-workspace">
            Workspace
          </label>
          <select
            id="doctor-workspace"
            className={select}
            value={workspace ?? ""}
            onChange={(e) => choose({ workspace: e.target.value, stack: undefined })}
            disabled={list.length === 0}
          >
            {list.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="doctor-stack">
            Stack
          </label>
          <select
            id="doctor-stack"
            className={select}
            value={stack ?? ""}
            onChange={(e) => choose({ stack: e.target.value || undefined })}
            disabled={!detail.data}
            title="Check one stack, or the whole workspace"
          >
            <option value="">Whole workspace</option>
            {detail.data?.stacks.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          <span className="flex-1" />
          {doctor.data && <Summary report={doctor.data} />}
          <button
            type="button"
            onClick={() => void doctor.refetch()}
            disabled={!workspace || doctor.isFetching}
            title="Check again"
            className={buttonVariants({ variant: "secondary" })}
          >
            <RotateCw size={15} className={doctor.isFetching ? "animate-spin" : undefined} aria-hidden />
            Check again
          </button>
        </div>

        {(workspaces.isPending || doctor.isFetching) && !doctor.data && (
          <div role="status" aria-label="Checking…" className="flex flex-col gap-4 pb-2 pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-6">
                <div className="skeleton h-4 w-4" />
                <div className="skeleton h-4 w-52" />
              </div>
            ))}
          </div>
        )}
        {error && (
          <p role="alert" className="m-0 pb-2 pt-2 text-base text-critical">
            {error}
          </p>
        )}
        {doctor.data && !error && <Results report={doctor.data} />}
      </Card>
    </>
  );
}
