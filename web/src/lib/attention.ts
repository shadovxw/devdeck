import type { FeatureSummary } from "./features";
import type { GitRepo } from "./git";
import type { DoctorReport } from "./types";

/** How a source of the board has answered. A board is never called clear on a guess. */
export type Source<T> = { state: "pending" } | { state: "error" } | { state: "none" } | { state: "ready"; data: T };

export type CounterId = "problems" | "behind" | "uncommitted" | "no-upstream" | "not-cloned";

export type Counter = {
  id: CounterId;
  label: string;
  count: number;
  /** What the count is made of: "2 commits", "1 critical · 4 warnings". */
  detail: string;
  tone: "critical" | "warning" | "neutral";
  /** The page that deals with it. */
  to: string;
};

export type Attention = {
  /** The counters that are not zero, most pressing first. */
  counters: Counter[];
  /** True only when every source has answered and none has anything for you. */
  allClear: boolean;
  /** What could not be told: a source that failed, so a clear board would be a guess. */
  unknown: string[];
  /** True while a source has not answered yet. */
  loading: boolean;
  repos: number;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The repositories and the health report, read for what needs you. A `none` source has nothing to check (no workspace yet). */
export function attention(input: { repos: Source<GitRepo[]>; doctor: Source<DoctorReport> }): Attention {
  const { repos, doctor } = input;
  const counters: Counter[] = [];
  const unknown: string[] = [];

  if (doctor.state === "ready") {
    const failures = Number.isFinite(doctor.data.failures) ? doctor.data.failures : 0;
    const warnings = Number.isFinite(doctor.data.warnings) ? doctor.data.warnings : 0;
    if (failures + warnings > 0) {
      counters.push({
        id: "problems",
        label: "Problems",
        count: failures + warnings,
        detail: [failures > 0 && `${failures} critical`, warnings > 0 && plural(warnings, "warning")].filter(Boolean).join(" · "),
        tone: failures > 0 ? "critical" : "warning",
        to: "/doctor",
      });
    }
  } else if (doctor.state === "error") {
    unknown.push("Health");
  }

  let repoCount = 0;
  if (repos.state === "ready") {
    const list = repos.data;
    repoCount = list.length;
    const behind = list.filter((r) => (r.work?.behind ?? 0) > 0);
    const dirty = list.filter((r) => (r.work?.changed ?? 0) > 0);
    const loose = list.filter((r) => r.work !== undefined && !r.work.detached && r.work.upstream === "");
    const gone = list.filter((r) => r.state === "missing");
    const sum = (rs: GitRepo[], f: (w: NonNullable<GitRepo["work"]>) => number) => rs.reduce((n, r) => n + (r.work ? f(r.work) : 0), 0);
    if (behind.length > 0) {
      counters.push({ id: "behind", label: "Behind", count: behind.length, detail: plural(sum(behind, (w) => w.behind), "commit"), tone: "warning", to: "/repos" });
    }
    if (dirty.length > 0) {
      counters.push({ id: "uncommitted", label: "Uncommitted", count: dirty.length, detail: plural(sum(dirty, (w) => w.changed), "file"), tone: "warning", to: "/repos" });
    }
    if (loose.length > 0) {
      counters.push({ id: "no-upstream", label: "No upstream", count: loose.length, detail: plural(loose.length, "branch", "branches"), tone: "warning", to: "/repos" });
    }
    if (gone.length > 0) {
      counters.push({ id: "not-cloned", label: "Not cloned", count: gone.length, detail: plural(gone.length, "repository", "repositories"), tone: "neutral", to: "/repos" });
    }
  } else if (repos.state === "error") {
    unknown.push("Repositories");
  }

  const loading = repos.state === "pending" || doctor.state === "pending";
  return { counters, allClear: !loading && unknown.length === 0 && counters.length === 0, unknown, loading, repos: repoCount };
}

/** A feature that has steps and has not finished them. */
export const inFlight = (f: FeatureSummary): boolean => f.steps > 0 && f.steps_done < f.steps;

/** The branches the cloned repositories sit on, most used first. Detached heads and repositories without a checkout have none. */
export function branchSpread(repos: GitRepo[]): { branch: string; repos: number }[] {
  const by = new Map<string, number>();
  for (const r of repos) {
    if (!r.work || r.work.detached || r.work.branch === "") continue;
    by.set(r.work.branch, (by.get(r.work.branch) ?? 0) + 1);
  }
  return [...by].map(([branch, n]) => ({ branch, repos: n })).sort((a, b) => b.repos - a.repos || a.branch.localeCompare(b.branch));
}
