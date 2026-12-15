import { Server } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { cn } from "@/lib/utils";

import { navByPath } from "../app/nav";
import { LevelMark } from "../design/LevelMark";
import { EmptyState } from "@/components/ui/empty-state";
import { CodeBlock } from "../design/CodeBlock";
import { PageHeader } from "../design/PageHeader";
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionLabel } from "../design/SectionLabel";
import { StatusDot, type Tone } from "../design/StatusDot";
import { pill, pillPrimary, pillSmall } from "../design/pills";
import {
  needsAwsSignIn,
  useAwsSignIn,
  useDisconnectHost,
  useForgetHostToken,
  useHostCompose,
  useHostInfo,
  useHostLogs,
  useHosts,
  useHostAction,
  useHostServices,
  useSaveHostToken,
  type AgentStack,
  type ComposeService,
  type HostAction,
  type HostView,
  type RemoteContainer,
} from "../lib/hosts";
import { readLine } from "../lib/log-line";
import { stagger } from "../lib/motion";
import { ActionOutput, ConfirmAction, RowActions, StackActions } from "./HostActions";
import { HostVersions, type Deploy } from "./HostVersions";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// A state is never colour alone: each has its own shape and a word.
type Shape = "dot" | "ring" | "triangle" | "square";

function Mark({ shape, color, label, hint }: Readonly<{ shape: Shape; color: string; label: string; hint?: string }>) {
  return (
    <span className="inline-flex items-center gap-2 text-ink-2" title={hint}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
        {shape === "dot" && <circle cx="6" cy="6" r="4.5" fill={color} />}
        {shape === "ring" && <circle cx="6" cy="6" r="4" fill="none" stroke={color} strokeWidth="1.6" />}
        {shape === "triangle" && <path d="M6 1.2 11 10.2H1Z" fill={color} />}
        {shape === "square" && <rect x="1.8" y="1.8" width="8.4" height="8.4" fill={color} />}
      </svg>
      {label}
    </span>
  );
}

function containerMark(c: RemoteContainer) {
  if (c.State === "running" && c.Health === "unhealthy") return <Mark shape="triangle" color="var(--warning)" label="Unhealthy" hint={c.Status} />;
  if (c.State === "running" && c.Health === "starting") return <Mark shape="ring" color="var(--accent)" label="Starting" hint={c.Status} />;
  if (c.State === "running") return <Mark shape="dot" color="var(--good)" label={c.Health === "healthy" ? "Healthy" : "Running"} hint={c.Status} />;
  if (c.State === "restarting") return <Mark shape="triangle" color="var(--warning)" label="Restarting" hint={c.Status} />;
  if (c.State === "exited" && c.ExitCode !== 0) return <Mark shape="square" color="var(--critical)" label={`Exited (${c.ExitCode})`} hint={c.Status} />;
  return <Mark shape="ring" color="var(--ink-3)" label={c.State === "exited" ? "Stopped" : c.State} hint={c.Status} />;
}

function ports(c: RemoteContainer): string {
  const seen = new Set<number>();
  for (const p of c.Publishers ?? []) if (p.PublishedPort > 0) seen.add(p.PublishedPort);
  return [...seen].sort((a, b) => a - b).join(", ");
}

type Writes = Readonly<{ busy: boolean; onPick: (a: HostAction) => void }>;

function Services({ host, stack, onLogs, writes }: Readonly<{ host: HostView; stack: string; onLogs: (service: string) => void; writes?: Writes }>) {
  const q = useHostServices(host.workspace, host.id, stack, true);
  if (q.isPending) return <output aria-label="Loading services" className="skeleton block h-24 w-full" />;
  if (q.isError) return <p role="alert" className="m-0 text-base text-critical">{q.error.message}</p>;
  if (q.data.length === 0) return <p className="m-0 text-sm text-ink-3">No container of this stack exists on the host. It hasn’t been brought up.</p>;
  return (
    <div className="overflow-x-auto">
      <Table aria-label={`Services of ${stack}`}>
        <TableHeader>
          <TableRow>
            <TableHead>Service</TableHead>
            <TableHead>State</TableHead>
            <TableHead>Image</TableHead>
            <TableHead>Ports</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.map((c) => (
            <TableRow key={c.Name}>
              <TableCell>
                <div className="font-medium text-ink">{c.Service}</div>
                <div className="font-mono text-sm text-ink-3">{c.Name}</div>
              </TableCell>
              <TableCell>{containerMark(c)}</TableCell>
              <TableCell className="max-w-[22rem] truncate font-mono text-sm text-ink-2" title={c.Image}>
                {c.Image}
              </TableCell>
              <TableCell className="font-mono text-sm text-ink-2">{ports(c) || "—"}</TableCell>
              <TableCell className="text-end">
                <span className="inline-flex gap-1.5">
                  {writes && <RowActions c={c} busy={writes.busy} onPick={writes.onPick} />}
                  <button type="button" className={pillSmall} onClick={() => onLogs(c.Service)} aria-label={`Logs of ${c.Service}`}>
                    Logs
                  </button>
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Compose({ host, stack }: Readonly<{ host: HostView; stack: string }>) {
  const q = useHostCompose(host.workspace, host.id, stack, true);
  if (q.isPending) return <output aria-label="Loading the compose file" className="skeleton block h-24 w-full" />;
  if (q.isError) return <p role="alert" className="m-0 text-base text-critical">{q.error.message}</p>;
  return (
    <div className="overflow-x-auto">
      <p className="m-0 mb-2 text-sm text-ink-3">Environment variables are shown by name only; their values never leave the host.</p>
      <Table aria-label={`Compose services of ${stack}`}>
        <TableHeader>
          <TableRow>
            <TableHead>Service</TableHead>
            <TableHead>Image</TableHead>
            <TableHead>Waits for</TableHead>
            <TableHead>Health check</TableHead>
            <TableHead>Ports</TableHead>
            <TableHead>Env</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.services.map((s) => (
            <TableRow key={s.name}>
              <TableCell className="font-medium text-ink">{s.name}</TableCell>
              <TableCell className="font-mono text-sm text-ink-2">
                {s.image ?? "—"}
                {s.build && <span className="ms-2 text-ink-3">(built)</span>}
              </TableCell>
              <TableCell className="text-base text-ink-2">
                {waitsFor(s)}
              </TableCell>
              <TableCell className="max-w-[16rem] truncate font-mono text-sm text-ink-3" title={s.healthcheck?.test}>
                {healthText(s)}
              </TableCell>
              <TableCell className="font-mono text-sm text-ink-2">{s.ports.join(", ") || "—"}</TableCell>
              <TableCell className="text-base text-ink-2" title={s.env.join("\n")}>
                {s.env.length}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function waitsFor(s: ComposeService): string {
  if (s.depends_on.length === 0) return "—";
  const why: Record<string, string> = { service_healthy: " (healthy)", service_completed_successfully: " (done)" };
  return s.depends_on.map((d) => d.service + (why[d.condition] ?? "")).join(", ");
}

function healthText(s: ComposeService): string {
  if (!s.healthcheck) return "—";
  return s.healthcheck.disabled ? "off" : s.healthcheck.test;
}

function logStatus(error: string | null, live: boolean, count: number): string {
  if (error) return "";
  return live ? `Live · ${count} lines` : "Connecting…";
}

function clock(ts?: string): string {
  if (!ts) return "";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour12: false });
}

function Logs({ host, stack, services, service, setService }: Readonly<{ host: HostView; stack: string; services: string[]; service: string; setService: (s: string) => void }>) {
  const { lines, error, live } = useHostLogs(host.workspace, host.id, stack, service, true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={`logs-${host.id}-${stack}`} className="text-base text-ink-2">
          Service
        </label>
        <NativeSelect id={`logs-${host.id}-${stack}`} wrapperClassName="min-w-[12rem]" value={service} onChange={(e) => setService(e.target.value)}>
          <NativeSelectOption value="">All services</NativeSelectOption>
          {services.map((s) => (
            <NativeSelectOption key={s} value={s}>
              {s}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <output className="text-sm text-ink-3">{logStatus(error, live, lines.length)}</output>
      </div>
      {error && (
        <p role="alert" className="m-0 text-base text-critical">
          {error}
        </p>
      )}
      <div ref={box} aria-label="Log lines" className="max-h-[28rem] min-h-[8rem] overflow-auto rounded-ctl bg-inset p-3 font-mono text-sm leading-5">
        {lines.length === 0 && !error && <span className="text-ink-3">Waiting for lines…</span>}
        {lines.map((l) => {
          if (l.error) {
            return (
              <div key={l.id} className="py-0.5 text-critical">
                {l.service ? `${l.service}: ` : ""}
                {l.error}
              </div>
            );
          }
          const r = readLine(l.line ?? "");
          return (
            <div key={l.id} className="flex items-baseline gap-3 border-b border-line/40 py-1 last:border-0">
              <span className="w-[4.5rem] shrink-0 text-ink-3 tabular-nums">{clock(l.ts)}</span>
              {!service && (
                <span className="w-[11rem] shrink-0 truncate text-accent" title={l.service}>
                  {l.service}
                </span>
              )}
              {r.level ? <LevelMark level={r.level} /> : <span className="w-[4.5rem] shrink-0" />}
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                <span className="text-ink">{r.message}</span>
                {r.fields.length > 0 && (
                  <span className="text-ink-3">
                    {r.message ? "  " : ""}
                    {r.fields.map(([k, v]) => (
                      <span key={k} className="me-3 inline-block">
                        {k}=<span className="text-ink-2">{v === "" ? '""' : v}</span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type View = "services" | "compose" | "logs" | "versions";

const VIEWS: { value: View; label: string }[] = [
  { value: "services", label: "Services" },
  { value: "compose", label: "Compose" },
  { value: "versions", label: "Versions" },
  { value: "logs", label: "Logs" },
];

function StackPanel({ host, stack, deploy }: Readonly<{ host: HostView; stack: AgentStack; deploy?: Deploy | null }>) {
  // A tag from a build opens the Versions tab, where it is filled in.
  const [view, setView] = useState<View>(deploy ? "versions" : "services");
  const [service, setService] = useState("");
  const [confirm, setConfirm] = useState<HostAction | null>(null);
  const services = useHostServices(host.workspace, host.id, stack.id, true);
  const action = useHostAction(host.workspace, host.id, stack.id);
  const names = [...new Set((services.data ?? []).map((c) => c.Service))].sort((a, b) => a.localeCompare(b));
  const writes = stack.allow_write ? { busy: action.state.running || confirm !== null, onPick: setConfirm } : undefined;
  return (
    <section aria-label={`Stack ${stack.name}`} className="flex flex-col gap-3 rounded-ctl bg-surface-1 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h3 className="m-0 text-base font-medium text-ink">{stack.name}</h3>
          <span className="font-mono text-sm text-ink-3" title={stack.allow_write ? "The agent on the host allows start, stop and restart for this stack. Each asks first." : "The agent on the host only lets devdeck look at this stack (allow_write is off)."}>
            {stack.allow_write ? "writes allowed on the host" : "read-only"}
          </span>
        </div>
        <Tabs value={view} onValueChange={setView}>
          <TabsList aria-label={`Views of ${stack.name}`}>
            {VIEWS.map((v) => (
              <TabsTrigger key={v.value} value={v.value}>
                {v.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      {writes && view === "services" && <StackActions busy={writes.busy} onPick={writes.onPick} />}
      {confirm && (
        <ConfirmAction
          action={confirm}
          stack={stack.name}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            void action.run(confirm);
            setConfirm(null);
          }}
        />
      )}
      <ActionOutput state={action.state} onDismiss={action.clear} />
      {view === "services" && (
        <Services
          host={host}
          stack={stack.id}
          writes={writes}
          onLogs={(s) => {
            setService(s);
            setView("logs");
          }}
        />
      )}
      {view === "compose" && <Compose host={host} stack={stack.id} />}
      {view === "versions" && <HostVersions host={host} stack={stack} deploy={deploy} />}
      {view === "logs" && <Logs host={host} stack={stack.id} services={names} service={service} setService={setService} />}
    </section>
  );
}

function TokenForm({ host }: Readonly<{ host: HostView }>) {
  const save = useSaveHostToken(host.workspace, host.id);
  const forget = useForgetHostToken(host.workspace, host.id);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const id = `token-${host.workspace}-${host.id}`;

  if (host.token_set && !editing) {
    return (
      <div className="flex flex-col gap-2">
        <SectionLabel>Agent token</SectionLabel>
        <div className="flex flex-wrap items-center gap-3 text-base text-ink-2">
          <span>Agent token saved in your OS keychain.</span>
          <span className="inline-flex gap-2">
            <button type="button" className={pillSmall} onClick={() => setEditing(true)}>
              Replace token
            </button>
            <button type="button" className={cn(pillSmall, "btn-danger")} disabled={forget.isPending} onClick={() => forget.mutate()}>
              Forget token
            </button>
          </span>
        </div>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(value, {
          onSuccess: () => {
            setValue("");
            setEditing(false);
          },
        });
      }}
    >
      <SectionLabel as="label" htmlFor={id}>
        Agent token
      </SectionLabel>
      <p className="m-0 text-sm text-ink-3">
        Run <code className="font-mono">devdeck agent token</code> on the host (it is in its token file) and paste it here. It is kept in your OS keychain and never shown again.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input id={id} type="password" autoComplete="off" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} className="w-[28rem] max-w-full" />
        <button type="submit" className={pillPrimary} disabled={value.trim() === "" || save.isPending}>
          Save token
        </button>
        {host.token_set && (
          <button type="button" className={pill} onClick={() => setEditing(false)}>
            Cancel
          </button>
        )}
      </div>
      {save.error && (
        <p role="alert" className="m-0 text-base text-critical">
          {save.error.message}
        </p>
      )}
    </form>
  );
}

/** A host's state: the status dot, then a word in mono. */
function HostStatus({ tone, ring, spin, label, hint }: Readonly<{ tone: Tone; ring?: boolean; spin?: boolean; label: string; hint?: string }>) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-sm text-ink-2" title={hint}>
      <StatusDot tone={tone} ring={ring} spin={spin} />
      {label}
    </span>
  );
}

function HostCard({ host, deploy }: Readonly<{ host: HostView; deploy?: Deploy | null }>) {
  const [connect, setConnect] = useState(host.tunnel.open);
  const enabled = host.token_set && (connect || host.tunnel.open);
  const info = useHostInfo(host.workspace, host.id, enabled);
  const disconnect = useDisconnectHost(host.workspace, host.id);
  const signIn = useAwsSignIn(host.workspace, host.id);

  let status = <HostStatus tone="neutral" label="Not connected" />;
  if (info.isFetching && !info.data) status = <HostStatus tone="primary" spin label="Connecting…" />;
  else if (info.isError) status = <HostStatus tone="critical" label="Can’t connect" />;
  else if (info.data && host.tunnel.open) status = <HostStatus tone="good" label="Connected" />;
  else if (info.data) status = <HostStatus tone="good" label="Connected" hint="The tunnel closes by itself after a few idle minutes." />;

  const meta = [host.instance, host.region, host.profile ? `profile ${host.profile}` : "default profile"].filter(Boolean).join(" · ");
  return (
    <Card aria-label={host.name} className="flex flex-col gap-4"><CardHeader><CardTitle>{host.name}</CardTitle><CardAction>{
        <div className="flex flex-wrap items-center gap-3">
          {status}
          {host.token_set && !info.data && (
            <button
              type="button"
              className={pill}
              disabled={info.isFetching}
              onClick={() => {
                if (connect) void info.refetch();
                else setConnect(true);
              }}
            >
              {info.isError ? "Try again" : "Connect"}
            </button>
          )}
          {info.data && (
            <button
              type="button"
              className={pill}
              disabled={disconnect.isPending}
              onClick={() => {
                setConnect(false);
                disconnect.mutate();
              }}
            >
              Disconnect
            </button>
          )}
        </div>
      }</CardAction></CardHeader>
      <div className="flex flex-col gap-1">
        <span className="font-mono text-sm text-ink-2">{meta}</span>
        <span className="text-sm text-ink-3">{host.workspace_name}</span>
      </div>

      {info.isError && (
        <p role="alert" className="m-0 text-base text-critical">
          {info.error.message}
        </p>
      )}
      {host.type === "aws-ssm" && (needsAwsSignIn(info.error?.message) || signIn.isPending || signIn.isError) && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={pill}
            disabled={signIn.isPending}
            title="Runs the AWS sign-in for this host's profile and opens its page in your browser. devdeck never sees or keeps your password."
            onClick={() => signIn.mutate()}
          >
            {signIn.isPending ? "Waiting for the browser…" : "Sign in to AWS"}
          </button>
          {signIn.isPending && <output className="text-sm text-ink-3">Finish signing in in the browser window that opened, then allow the request.</output>}
          {signIn.isError && (
            <p role="alert" className="m-0 text-base text-critical">
              {signIn.error.message}
            </p>
          )}
        </div>
      )}
      <TokenForm host={host} />

      {info.data && (
        <div className="flex flex-col gap-3">
          <p className="m-0 font-mono text-sm text-ink-3">
            Agent {info.data.version} · {info.data.stacks.length} {info.data.stacks.length === 1 ? "stack" : "stacks"}
          </p>
          {info.data.stacks.map((s) => (
            <StackPanel key={s.id} host={host} stack={s} deploy={deploy} />
          ))}
        </div>
      )}
    </Card>
  );
}

const example = `hosts:
  - id: dev-box
    name: Dev box
    type: aws-ssm
    aws:
      instance: i-0123456789abcdef0
      region: ap-south-1
      profile: dev`;

/** A tag a build pushed, from ?deploy=repository:tag. Anything else is ignored. */
function parseDeploy(raw: string | null): Deploy | null {
  if (!raw) return null;
  const i = raw.lastIndexOf(":");
  if (i < 1) return null;
  const repository = raw.slice(0, i);
  const tag = raw.slice(i + 1);
  if (!/^[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)+$/.test(repository) || !/^\w[\w.-]{0,127}$/.test(tag)) return null;
  return { repository, tag };
}

/** Machines that run devdeck's agent, reached through an SSM tunnel: their stacks, services and live logs. */
export function HostsPage() {
  const item = navByPath("/hosts");
  const hosts = useHosts();
  const [params] = useSearchParams();
  const deploy = parseDeploy(params.get("deploy"));
  const header = <PageHeader title={item.label} group={item.group} description="Compose stacks on other machines, reached through an SSM tunnel that opens when you need it." />;

  if (hosts.isPending) {
    return (
      <>
        {header}
        <output aria-label="Loading…" className="skeleton mt-4 block h-40 w-full" />
      </>
    );
  }
  if (hosts.isError) {
    return (
      <>
        {header}
        <p role="alert" className="mt-4 text-ink-3">
          Could not read the hosts: {hosts.error.message}
        </p>
      </>
    );
  }
  if (hosts.data.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={Server}
          variant="hosts"
          empty={{
            headline: "No hosts connected",
            text: "Add the machine to your workspace’s workspace.yaml, run devdeck agent on it, then come back here.",
            kicker: "00 $ Hosts · none connected",
            cta: { label: "Add host", to: "/workspaces" },
            command: "devdeck agent",
          }}
        />
        <CodeBlock label="Example · workspace.yaml" code={example} className="enter mx-auto w-full max-w-[560px] text-start" style={stagger(4)} />
      </>
    );
  }
  return (
    <>
      {header}
      {deploy && (
        <output className="enter mt-4 block rounded-ctl bg-fill p-3 text-base text-ink-2" style={stagger(1)}>
          Deploying <span className="font-mono text-ink">{deploy.repository}:{deploy.tag}</span>: connect the host it should go to, then open Versions on its stack.
        </output>
      )}
      <div className="enter mt-4 flex flex-col gap-4" style={stagger(1)}>
        {hosts.data.map((h) => (
          <HostCard key={`${h.workspace}/${h.id}`} host={h} deploy={deploy} />
        ))}
      </div>
    </>
  );
}
