import { Boxes } from "lucide-react";
import { lazy, Suspense, type ReactNode } from "react";
import { Link } from "react-router";

import { navByPath } from "../app/nav";
import { quietButton } from "../design/buttons";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useHosts } from "../lib/hosts";
import { stagger } from "../lib/motion";
import { NeedsAttention, WorkInFlight } from "./overview/Board";
import { useRuns } from "../lib/queries";
import { isProblem } from "../lib/runs";
import { dockerBytes, gigabytes, percentOf, useDockerUsage, useMachineUsage, type DockerUsage, type Space } from "../lib/system";
import type { RunStatus } from "../lib/types";
import { StopAll } from "./home/StopAll";

const charts = () => import("./overview/charts");
const Trend = lazy(() => charts().then((m) => ({ default: m.Trend })));
const Donut = lazy(() => charts().then((m) => ({ default: m.Donut })));
const MemoryBars = lazy(() => charts().then((m) => ({ default: m.MemoryBars })));

/** Holds a graph's place while its code loads. */
const Graph = ({ className, children }: Readonly<{ className: string; children: ReactNode }>) => (
  <Suspense fallback={<div className={`skeleton ${className}`} />}>{children}</Suspense>
);

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** The one line about stacks, only while some run: how many, Stop all, and the way to Projects. */
function RunningStrip({ runs }: Readonly<{ runs: RunStatus[] }>) {
  const problems = runs.flatMap((r) => r.services.filter(isProblem)).length;
  return (
    <section aria-label="Running now" data-ui="running-strip" className="enter flex flex-wrap items-center gap-x-4 gap-y-2" style={stagger(1)}>
      <p data-ui="quiet-line" className="m-0">
        {plural(runs.length, "project")} running
        {problems > 0 && <span data-tone="bad"> · {plural(problems, "problem")}</span>}
      </p>
      <span className="flex-1" />
      <StopAll runs={runs} />
      <Link to="/workspaces" viewTransition className={quietButton}>
        <Boxes aria-hidden className="size-4" />
        Open projects
      </Link>
    </section>
  );
}

function DiskRing({ name, space }: Readonly<{ name: string; space: Space }>) {
  return (
    <li className="flex min-w-0 items-center gap-4">
      <Graph className="size-44 shrink-0 rounded-full">
        <Donut label={name} percent={percentOf(space)} size={176} />
      </Graph>
      <div data-ui="usage-facts" className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-ink" title={name}>
          {name}
        </span>
        <span>
          {gigabytes(space.used)} of {gigabytes(space.total)}
        </span>
        <span>{gigabytes(space.total - space.used)} free</span>
      </div>
    </li>
  );
}

const Failed = ({ what }: Readonly<{ what: string }>) => (
  <p role="alert" className="m-0 text-base text-ink-2">
    {what} couldn’t be read. Trying again.
  </p>
);

function Machine() {
  const usage = useMachineUsage();
  const m = usage.data;
  if (!m) {
    return usage.isError ? <Failed what="This computer’s usage" /> : <div role="status" aria-label="Loading…" className="skeleton h-40 w-full" />;
  }
  const cpu = Math.round(m.cpu_percent);
  const now = m.history[m.history.length - 1].at;
  return (
    <div className="enter h-full" style={stagger(4)}>
      <Card aria-label="Machine" className="h-full"><CardHeader><CardTitle>Machine</CardTitle></CardHeader>
        <div className="grid items-start gap-x-8 gap-y-6 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          <div className="min-w-0">
            <SectionLabel>CPU</SectionLabel>
            <p data-ui="usage-big" className="m-0 mt-2">
              {cpu}%
            </p>
            <p data-ui="usage-facts" className="mb-2 mt-1">
              {plural(m.cpu_threads, "thread")}
            </p>
            <Graph className="h-14 w-full">
              <Trend compact label="CPU" points={m.history.map((h) => ({ ago: Math.round((h.at - now) / 1000), value: h.cpu }))} />
            </Graph>
          </div>
          <div className="min-w-0">
            <SectionLabel>Memory</SectionLabel>
            <p data-ui="usage-big" className="m-0 mt-2">
              {percentOf(m.memory)}%
            </p>
            <p data-ui="usage-facts" className="mb-2 mt-1">
              {gigabytes(m.memory.used)} of {gigabytes(m.memory.total)} RAM
            </p>
            <Graph className="h-14 w-full">
              <Trend compact label="Memory" points={m.history.map((h) => ({ ago: Math.round((h.at - now) / 1000), value: h.memory }))} />
            </Graph>
          </div>
          <div className="min-w-0">
            <SectionLabel>Disk space</SectionLabel>
            <ul data-ui="disk-grid" className="m-0 mt-2 grid list-none gap-4 p-0">
              {m.disks.map((d) => (
                <DiskRing key={d.mount} name={d.mount} space={d} />
              ))}
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}

function UsageTable({ label, head, rows }: Readonly<{ label: string; head: string[]; rows: string[][] }>) {
  return (
    <div className="min-w-0 overflow-x-auto">
      {/* Its own hook (data-ui) keeps the compact look of the usage tables. */}
      <Table data-ui="usage-table" aria-label={label}>
        <TableHeader>
          <TableRow>
            {head.map((h) => (
              <TableHead key={h} scope="col">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((cells) => (
            <TableRow key={cells[0]}>
              {cells.map((c, i) => (
                <TableCell key={head[i]}>{c}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function DockerBody({ d }: Readonly<{ d: DockerUsage }>) {
  if (d.state !== "on") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="m-0 text-base text-ink-2">{d.state === "missing" ? "Docker isn’t installed" : "Docker isn’t running"}</p>
        <Link to="/doctor" viewTransition className={quietButton}>
          Check in Health
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {d.vm_bytes ? (
        <p data-ui="usage-facts" className="m-0" title="The memory of the WSL virtual machine Docker Desktop runs in. It also holds any other WSL distribution.">
          Memory in all (WSL) <strong className="font-medium text-ink">{gigabytes(d.vm_bytes)}</strong>
        </p>
      ) : null}
      <div className="grid items-start gap-6">
        {d.containers.length > 0 ? (
          <div className="min-w-0">
            <Graph className="h-24 w-full">
              <MemoryBars rows={d.containers.map((c) => ({ name: c.name, bytes: dockerBytes(c.memory), text: `${c.memory} · CPU ${c.cpu}` })).sort((a, b) => b.bytes - a.bytes)} />
            </Graph>
            {/* The same numbers as a table, for screen readers. */}
            <div className="sr-only">
              <UsageTable label="Memory by container" head={["Container", "Memory", "CPU"]} rows={d.containers.map((c) => [c.name, c.memory, c.cpu])} />
            </div>
          </div>
        ) : (
          <p data-ui="usage-facts" className="m-0">
            No containers running
          </p>
        )}
        {d.disk_error ? (
          <p role="alert" className="m-0 text-base text-ink-2">
            {d.disk_error}
          </p>
        ) : (
          <UsageTable label="Docker disk space" head={["On disk", "Count", "Size", "Can free"]} rows={d.disk.map((u) => [u.type, u.count, u.size, u.reclaimable])} />
        )}
      </div>
    </div>
  );
}

function Docker() {
  const docker = useDockerUsage();
  let body = <div role="status" aria-label="Asking Docker…" className="skeleton h-20 w-full" />;
  if (docker.data) body = <DockerBody d={docker.data} />;
  else if (docker.isError) body = <Failed what="Docker’s usage" />;
  return (
    <Card aria-label="Docker" className="flex-1"><CardHeader><CardTitle>Docker</CardTitle></CardHeader>{body}</Card>
  );
}

/** What exists to work with: stacks running, containers up, tunnels open. Read from what other pages already hold. */
function Stack({ running }: Readonly<{ running: number }>) {
  const docker = useDockerUsage();
  const hosts = useHosts();
  const containers = docker.data?.state === "on" ? docker.data.containers.length : undefined;
  const tunnels = Array.isArray(hosts.data) ? hosts.data.filter((h) => h.tunnel.open).length : undefined;
  const row = (label: string, value: string | undefined) => (
    <li className="flex items-baseline justify-between gap-4">
      <span className="text-ink-2">{label}</span>
      <span data-ui="usage-facts" className="tabular-nums" title={value === undefined ? "Not known: Docker isn’t running, or still being asked" : undefined}>
        {value ?? "–"}
      </span>
    </li>
  );
  return (
    <Card aria-label="Running" className="flex-1"><CardHeader><CardTitle>Running</CardTitle></CardHeader>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {row("Projects running", String(running))}
        {row("Containers up", containers === undefined ? undefined : String(containers))}
        {row("Tunnels open", tunnels === undefined ? undefined : String(tunnels))}
      </ul>
    </Card>
  );
}

/** Overview: what this computer is using now (dev-plans/2026-11-29-machine-overview). */
export function OverviewPage() {
  const item = navByPath("/overview");
  const runs = (useRuns().data ?? []).filter((r) => r.state !== "stopped");
  return (
    <>
      <PageHeader title={item.label} group={item.group} description="What needs you, the work in flight, and how this computer is doing." />
      <div data-ui="overview" className="mt-6 flex flex-col gap-4">
        <div className="enter" style={stagger(1)}>
          <NeedsAttention />
        </div>
        {runs.length > 0 && <RunningStrip runs={runs} />}
        <div className="enter" style={stagger(2)}>
          <WorkInFlight />
        </div>
        {/* Stack and Docker stacked at the left, Machine beside them: the page fills the screen. */}
        <div className="enter grid items-stretch gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,28rem),1fr))]" style={stagger(3)}>
          <div className="flex min-w-0 flex-col gap-4">
            <Stack running={runs.length} />
            <Docker />
          </div>
          <Machine />
        </div>
      </div>
    </>
  );
}
