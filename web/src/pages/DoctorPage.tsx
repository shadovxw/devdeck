import { RotateCw } from "lucide-react";
import { Link, useSearchParams } from "react-router";

import { navByPath } from "../app/nav";
import { defaultDoctorWorkspace } from "../app/nav-status";
import { CheckRow } from "@/components/ui/check-row";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { StatusMark } from "@/components/ui/status-mark";
import { ApiError } from "../lib/api";
import { pickProject, useCurrentProject } from "../lib/current-project";
import { stagger } from "../lib/motion";
import { useDoctor, useWorkspace, useWorkspaces } from "../lib/queries";
import type { DoctorCheck, DoctorReport } from "../lib/types";
import { FixButton } from "./doctor/FixButton";

const GROUPS: Array<{ id: DoctorCheck["group"]; label: string }> = [
  { id: "tools", label: "Tools" },
  { id: "repos", label: "Repos" },
  { id: "stacks", label: "Stacks" },
  { id: "git", label: "Git" },
  { id: "hosts", label: "Remote hosts" },
  { id: "claude", label: "Claude Code" },
];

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
                <CheckRow
                  key={c.id}
                  check={c}
                  action={c.action && <FixButton action={c.action} check={c.id} workspace={report.workspace} stack={report.stack} />}
                />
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
  // With no project yet, only what every project needs is checked.
  const basics = workspaces.isSuccess && list.length === 0;
  const doctor = useDoctor(basics ? "" : workspace, stack);

  const choose = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  };

  const error = doctor.error instanceof ApiError ? doctor.error.message : doctor.isError ? "The check couldn’t be run." : undefined;

  return (
    <>
      <PageHeader title={item.label} group={item.group} description="Checks your machine for the tools, repositories and stacks of a workspace, and helps you fix what is missing." />

      <Card aria-label="Checks" className="enter mt-4" style={stagger(1)}><CardHeader><CardTitle>Checks</CardTitle></CardHeader>
        <div className="flex flex-wrap items-center gap-3 pb-3">
          {basics ? (
            <p className="m-0 text-base text-ink-2">
              What every project needs.{" "}
              <Link viewTransition to="/workspaces" className="text-accent hover:underline">
                Add a project
              </Link>{" "}
              to check its repos too.
            </p>
          ) : (
            <>
              <label className="sr-only" htmlFor="doctor-workspace">
                Workspace
              </label>
              <NativeSelect
                id="doctor-workspace"
                wrapperClassName="max-w-[16rem]"
                value={workspace ?? ""}
                onChange={(e) => choose({ workspace: e.target.value, stack: undefined })}
              >
                {list.map((w) => (
                  <NativeSelectOption key={w.id} value={w.id}>
                    {w.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>

              <label className="sr-only" htmlFor="doctor-stack">
                Stack
              </label>
              <NativeSelect
                id="doctor-stack"
                wrapperClassName="max-w-[16rem]"
                value={stack ?? ""}
                onChange={(e) => choose({ stack: e.target.value || undefined })}
                disabled={!detail.data}
                title="Check one stack, or the whole workspace"
              >
                <NativeSelectOption value="">Whole workspace</NativeSelectOption>
                {detail.data?.stacks.map((s) => (
                  <NativeSelectOption key={s.name} value={s.name}>
                    {s.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </>
          )}

          <span className="flex-1" />
          {doctor.data && <Summary report={doctor.data} />}
          <Button
            variant="secondary"
            onClick={() => void doctor.refetch()}
            disabled={(!workspace && !basics) || doctor.isFetching}
            title="Check again"
          >
            <RotateCw size={15} className={doctor.isFetching ? "animate-spin" : undefined} aria-hidden />
            Check again
          </Button>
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
