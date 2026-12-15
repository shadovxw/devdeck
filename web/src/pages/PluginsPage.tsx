import { RotateCw } from "lucide-react";

import { navByPath } from "../app/nav";
import { DataTable, RowActions } from "../design/DataTable";
import { PageHeader } from "../design/PageHeader";
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { stagger } from "../lib/motion";
import { useCheckPlugin, usePlugins } from "../lib/queries";
import type { Plugin } from "../lib/types";
import { buttonVariants } from "@/components/ui/button";

function installHint(p: Plugin): string | undefined {
  if (p.status.state !== "missing") return p.status.detail || p.description;
  const cmds = (p.needs ?? []).flatMap((n) => (n.install ?? []).map((i) => `${i.method}: ${i.command}`));
  return [p.status.detail, ...cmds].filter(Boolean).join("\n");
}

function Row({ plugin }: { plugin: Plugin }) {
  const check = useCheckPlugin();
  const busy = check.isPending && check.variables === plugin.id;
  return (
    <tr title={plugin.description}>
      <td>
        <StatusBadge state={plugin.status.state} title={installHint(plugin)} />
      </td>
      <td data-cell="name" className="whitespace-nowrap">
        {plugin.name}
        <span className="ms-2 font-mono text-sm font-normal text-ink-3">{plugin.id}</span>
      </td>
      <td className="hidden text-ink-3 lg:table-cell">{plugin.category}</td>
      <td data-cell="meta" className="whitespace-nowrap tabular-nums">
        {plugin.status.version ?? ""}
      </td>
      <td className="hidden max-w-[34ch] truncate text-ink-3 lg:table-cell" title={plugin.status.detail}>
        {plugin.status.detail}
      </td>
      <td className="text-end">
        <RowActions>
          <button
            type="button"
            onClick={() => check.mutate(plugin.id)}
            disabled={busy}
            title="Check again"
            aria-label={`Check ${plugin.name} again`}
            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
          >
            <RotateCw size={15} className={busy ? "animate-spin" : undefined} />
          </button>
        </RowActions>
      </td>
    </tr>
  );
}

export function PluginsPage() {
  const item = navByPath("/plugins");
  const { data, isPending, isError, isFetching, refetch } = usePlugins();

  return (
    <>
      <PageHeader title={item.label} group={item.group} description="The tools devdeck checks for: what each is, which version is installed, and how to get it." />

      <Card aria-label="Plugins" className="enter mt-4" style={stagger(1)}><CardHeader><CardTitle>{data ? `Plugins · ${data.length}` : "Plugins"}</CardTitle><CardAction>{
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            title="Run every plugin’s check again"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            <RotateCw size={15} className={isFetching ? "animate-spin" : undefined} aria-hidden />
            Check all
          </button>
        }</CardAction></CardHeader>
        {isPending && (
          <div role="status" aria-label="Loading plugins…" className="flex flex-col gap-4 pt-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-8">
                <div className="skeleton h-4 w-20" />
                <div className="skeleton h-4 w-44" />
                <div className="skeleton h-4 w-14" />
              </div>
            ))}
          </div>
        )}
        {isError && <p className="m-0 py-4 text-ink-3">Could not load plugins.</p>}
        {data && (
          <DataTable label="Plugins">
            <thead>
              <tr>
                <th>Status</th>
                <th>Plugin</th>
                <th className="hidden lg:table-cell">Category</th>
                <th>Version</th>
                <th className="hidden lg:table-cell">Detail</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <Row key={p.id} plugin={p} />
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>
    </>
  );
}
