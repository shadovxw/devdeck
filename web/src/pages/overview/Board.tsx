// The Overview's top rows (dev-plans/2026-12-05-ui-audit, stage 5): what needs you, and the work in
// flight. Everything here is read from what other pages already load; nothing new is asked of the
// server. The counting is in lib/attention.ts.
import { Link } from "react-router";

import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { StatusDot } from "@/components/ui/status-dot";
import { attention, branchSpread, inFlight, type Counter, type Source } from "../../lib/attention";
import { useFeatures } from "../../lib/features";
import { useGitRepos, type GitRepo } from "../../lib/git";
import { useHosts } from "../../lib/hosts";
import { useDoctor, useWorkspaces } from "../../lib/queries";
import { defaultDoctorWorkspace } from "../../app/nav-status";
import type { DoctorReport } from "../../lib/types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A query's answer as a Source. An answer of the wrong shape (an empty list where a report was due) is read as nothing, never as a failure. */
function source<T>(q: { isPending: boolean; isError: boolean; data: T | undefined }, shaped: (d: T) => boolean): Source<T> {
  if (q.isError) return { state: "error" };
  if (q.isPending || q.data === undefined) return { state: "pending" };
  return shaped(q.data) ? { state: "ready", data: q.data } : { state: "ready", data: [] as unknown as T };
}

/** One counter: a number, its word and what it is made of, and the way to the page that deals with it. */
function CounterLink({ c }: Readonly<{ c: Counter }>) {
  return (
    <li className="min-w-0">
      <Link to={c.to} viewTransition data-ui="counter" data-tone={c.tone} className="flex flex-col gap-1 py-1 hover:text-ink" title={`${c.label}: ${c.detail}`}>
        <span className="flex items-baseline gap-2">
          <StatusDot tone={c.tone === "neutral" ? "neutral" : c.tone} />
          <span data-ui="counter-count">{c.count}</span>
        </span>
        <SectionLabel as="span">{c.label}</SectionLabel>
        <span data-ui="usage-facts">{c.detail}</span>
      </Link>
    </li>
  );
}

/** What needs you now, or one quiet line when nothing does. A source that has not answered, or failed, is never read as clear. */
export function NeedsAttention() {
  const workspaces = useWorkspaces();
  const checked = defaultDoctorWorkspace(workspaces.data ?? []);
  // The same query as the sidebar's Health dot, so opening Overview does not run Doctor again.
  const doctorQ = useDoctor(checked, undefined);
  const reposQ = useGitRepos();
  const hostsQ = useHosts();

  const repos = source<GitRepo[]>(reposQ, Array.isArray);
  let doctor: Source<DoctorReport> = { state: "none" };
  if (workspaces.isPending) doctor = { state: "pending" };
  else if (checked !== undefined) doctor = source<DoctorReport>(doctorQ, (d) => typeof d?.failures === "number");
  const a = attention({ repos, doctor });
  const hosts = Array.isArray(hostsQ.data) ? hostsQ.data.length : 0;

  // A quiet line, not a grey box, while the first answers come in. Repositories can take seconds.
  if (a.loading && a.counters.length === 0) {
    return (
      <p role="status" data-ui="quiet-line" className="m-0 flex items-center gap-2">
        <StatusDot tone="neutral" />
        Checking what needs you…
      </p>
    );
  }
  if (a.unknown.length > 0) {
    return (
      <p role="status" data-ui="quiet-line" className="m-0">
        Couldn’t read {a.unknown.join(" and ").toLowerCase()}
      </p>
    );
  }
  if (a.allClear) {
    return (
      <p role="status" data-ui="quiet-line" className="m-0 flex items-center gap-2">
        <StatusDot tone="good" />
        All clear · {plural(a.repos, "repo")}
        {hosts > 0 && ` · ${plural(hosts, "host")}`}
      </p>
    );
  }
  // data-alert: the card glows once when something needs you (design/pieces.css), the page's only motion.
  return (
    <Card aria-label="Needs attention" data-alert={a.counters.some((c) => c.tone === "critical") ? "critical" : "warning"}><CardHeader><CardTitle>Needs attention</CardTitle></CardHeader>
      <ul data-ui="counters" className="m-0 grid list-none gap-x-6 gap-y-4 p-0">
        {a.counters.map((c) => (
          <CounterLink key={c.id} c={c} />
        ))}
      </ul>
      {a.loading && (
        <p role="status" data-ui="quiet-line" className="m-0 mt-4">
          Still checking repositories…
        </p>
      )}
    </Card>
  );
}

/** A thin progress line: a track, and the part done. */
function Bar({ done, total }: Readonly<{ done: number; total: number }>) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div data-ui="bar" role="meter" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} steps`}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

const MAX_FEATURES = 5;
const MAX_BRANCHES = 6;

/** The features with steps left, as slim rows with the repositories they touch. */
function ActiveFeatures() {
  const q = useFeatures();
  const list = (Array.isArray(q.data?.features) ? q.data.features : []).filter(inFlight);
  let body = <p className="m-0 text-base text-ink-2">Nothing in flight</p>;
  if (q.isPending) body = <p role="status" className="m-0 text-base text-ink-2">Loading features…</p>;
  else if (q.isError) body = <p className="m-0 text-base text-ink-2">Features couldn’t be read</p>;
  else if (list.length > 0) {
    body = (
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {list.slice(0, MAX_FEATURES).map((f) => (
          <li key={`${f.workspace}/${f.name}`} className="flex min-w-0 flex-col gap-1.5">
            <Link to={`/features/${encodeURIComponent(f.workspace)}/${encodeURIComponent(f.name)}`} viewTransition className="flex min-w-0 items-baseline justify-between gap-4 text-ink hover:underline">
              <span className="truncate font-medium">{f.title || f.name}</span>
              <span data-ui="usage-facts" className="shrink-0 tabular-nums">
                {f.steps_done}/{f.steps}
              </span>
            </Link>
            <Bar done={f.steps_done} total={f.steps} />
            {f.repos.length > 0 && (
              <span data-ui="usage-facts" className="truncate">
                {f.repos.join(" · ")}
              </span>
            )}
          </li>
        ))}
      </ul>
    );
  }
  return <Card aria-label={list.length > 0 ? `Active features · ${list.length}` : "Active features"}><CardHeader><CardTitle>{list.length > 0 ? `Active features · ${list.length}` : "Active features"}</CardTitle></CardHeader>{body}</Card>;
}

/** Which branches the cloned repositories sit on, and how many are on each. */
function Branches() {
  const q = useGitRepos();
  const spread = branchSpread(Array.isArray(q.data) ? q.data : []);
  const repos = spread.reduce((n, b) => n + b.repos, 0);
  let body = <p className="m-0 text-base text-ink-2">No cloned repositories</p>;
  if (q.isPending) body = <p role="status" className="m-0 text-base text-ink-2">Reading repositories…</p>;
  else if (q.isError) body = <p className="m-0 text-base text-ink-2">Repositories couldn’t be read</p>;
  else if (spread.length > 0) {
    body = (
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {spread.slice(0, MAX_BRANCHES).map((b) => (
          <li key={b.branch} className="flex min-w-0 items-baseline justify-between gap-4">
            <span className="truncate font-mono text-sm text-ink">{b.branch}</span>
            <span data-ui="usage-facts" className="shrink-0 tabular-nums">
              {plural(b.repos, "repo")}
            </span>
          </li>
        ))}
        {spread.length > MAX_BRANCHES && (
          <li data-ui="usage-facts">
            and {spread.length - MAX_BRANCHES} more
          </li>
        )}
      </ul>
    );
  }
  return <Card aria-label={spread.length > 0 ? `Branches · ${spread.length} across ${plural(repos, "repo")}` : "Branches"}><CardHeader><CardTitle>{spread.length > 0 ? `Branches · ${spread.length} across ${plural(repos, "repo")}` : "Branches"}</CardTitle></CardHeader>{body}</Card>;
}

/** Work in flight: the features under way, and where the repositories are. */
export function WorkInFlight() {
  return (
    <div className="grid items-stretch gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
      <ActiveFeatures />
      <Branches />
    </div>
  );
}
