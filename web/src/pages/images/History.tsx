import { useState } from "react";

import { pill, pillDanger } from "../../design/pills";
import { useClearBuilds, type BuildRecord } from "../../lib/docker";
import { ago, took } from "../../lib/time";
import { useNow } from "../../lib/use-now";
import { Mark, short } from "./parts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** The builds that finished, newest first, with a way to clear the list. */
export function History({ builds, workspace }: Readonly<{ builds: BuildRecord[]; workspace: string }>) {
  const now = useNow(true, 30_000);
  const clear = useClearBuilds();
  const [sure, setSure] = useState(false);
  return (
    <section id="build-history" aria-label="Build history" className="mt-6 flex flex-col gap-3 rounded-ctl bg-inset p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-base font-medium text-ink">Build history</h2>
        {builds.length > 0 &&
          (sure ? (
            <span className="flex items-center gap-2 text-base text-ink-2">
              Clear this project’s list?
              <button
                type="button"
                className={pillDanger}
                onClick={() => {
                  clear.mutate(workspace);
                  setSure(false);
                }}
              >
                Clear
              </button>
              <button type="button" className={pill} onClick={() => setSure(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className={pill} onClick={() => setSure(true)}>
              Clear list
            </button>
          ))}
      </div>
      {builds.length === 0 ? (
        <p className="m-0 text-sm text-ink-3">Nothing has been built yet.</p>
      ) : (
        <div className="max-h-[22rem] overflow-auto">
          <Table aria-label="Builds">
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Image</TableHead>
                <TableHead>Commit</TableHead>
                <TableHead>Account</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Took</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {builds.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="whitespace-nowrap text-base text-ink-2">{ago(b.at, now)}</TableCell>
                  <TableCell className="font-mono text-sm text-ink">
                    {b.repository}:{b.tag}
                  </TableCell>
                  <TableCell className="font-mono text-sm text-ink-2">
                    {short(b.revision) || "—"}
                    {b.dirty ? " +changes" : ""}
                  </TableCell>
                  <TableCell className="text-base text-ink-2">{b.account}</TableCell>
                  <TableCell title={b.error}>
                    <Mark ok={b.ok}>{b.ok ? "Pushed" : "Failed"}</Mark>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-ink-3">{took(b.seconds)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
