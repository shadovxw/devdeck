import { RotateCw } from "lucide-react";

import { navByPath } from "../app/nav";
import { RowActions, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
    <TableRow title={plugin.description}>
      <TableCell>
        <StatusBadge state={plugin.status.state} title={installHint(plugin)} />
      </TableCell>
      <TableCell data-cell="name" className="whitespace-nowrap">
        {plugin.name}
        <span className="ms-2 font-mono text-sm font-normal text-ink-3">{plugin.id}</span>
      </TableCell>
      <TableCell className="hidden text-ink-3 lg:table-cell">{plugin.category}</TableCell>
      <TableCell data-cell="meta" className="whitespace-nowrap tabular-nums">
        {plugin.status.version ?? ""}
      </TableCell>
      <TableCell className="hidden max-w-[34ch] truncate text-ink-3 lg:table-cell" title={plugin.status.detail}>
        {plugin.status.detail}
      </TableCell>
      <TableCell className="text-end">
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
      </TableCell>
    </TableRow>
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
          <Table aria-label="Plugins">
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead>Plugin</TableHead>
                <TableHead className="hidden lg:table-cell">Category</TableHead>
                <TableHead>Version</TableHead>
                <TableHead className="hidden lg:table-cell">Detail</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((p) => (
                <Row key={p.id} plugin={p} />
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
