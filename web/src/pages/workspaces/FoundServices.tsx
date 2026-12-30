import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { portOk, withPort, type ComposeRow, type Rows, type ServiceRow } from "../../lib/found";
import type { FoundRepo } from "../../lib/types";

/** One suggested service: on or off, its command and its port, and which file each came from. */
function Service({ row, onChange }: Readonly<{ row: ServiceRow; onChange: (row: ServiceRow) => void }>) {
  return (
    <li className="flex flex-col gap-2 py-1.5">
      <label data-ui="new-repo" className="flex cursor-pointer items-center gap-3 px-2 py-1">
        <Checkbox checked={row.on} onCheckedChange={(on) => onChange({ ...row, on: on === true })} aria-label={`Run ${row.id}`} />
        <span className="min-w-0 truncate text-base text-ink">{row.id}</span>
        <span data-ui="new-repo-type">{row.kind}</span>
        <span className="min-w-0 flex-1 truncate text-end text-sm text-ink-3">{row.on ? row.dir : (row.why ?? row.dir)}</span>
      </label>
      {row.on && (
        <div className="flex flex-wrap items-start gap-3 ps-9 pe-2">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-sm text-ink-3">
            {row.kind === "go" ? "Package" : "Command"}
            <Input
              value={row.cmd}
              onChange={(e) => onChange({ ...row, cmd: e.target.value })}
              aria-label={`${row.kind === "go" ? "Package" : "Command"} of ${row.id}`}
              aria-invalid={row.cmd.trim() === ""}
              spellCheck={false}
              autoComplete="off"
              className="font-mono"
            />
            <span className="break-words">from {row.from.cmd}</span>
          </label>
          <div className="flex w-[180px] flex-col gap-1.5 text-sm text-ink-3">
            <span>Port</span>
            <Input
              value={row.port}
              onChange={(e) => onChange(withPort(row, e.target.value.trim()))}
              aria-label={`Port of ${row.id}`}
              aria-invalid={!portOk(row.port)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Which one?"
              title="devdeck waits for this port to answer. Leave it empty if the service has none."
              className="font-mono"
            />
            {!portOk(row.port) && <span className="text-warning">1 to 65535, or empty.</span>}
            {row.port === "" && row.usual_port ? (
              <Button variant="secondary" onClick={() => onChange(withPort(row, String(row.usual_port)))} title={`No file names a port. ${row.usual_port} is the one its tool uses unless told otherwise.`} className="self-start">
                Use {row.usual_port}
              </Button>
            ) : (
              <span className="break-words">{row.port === "" ? "none if empty" : row.from.port ? `from ${row.from.port}` : ""}</span>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** What one repo can run: its services, what its compose files start, and what to know first. */
export function FoundServices({ found, rows, onChange }: Readonly<{ found: FoundRepo; rows: Rows; onChange: (rows: Rows) => void }>) {
  const services = rows.services.filter((s) => s.repo === found.repo);
  const compose = rows.compose.filter((c) => c.repo === found.repo);
  const setService = (row: ServiceRow) => onChange({ ...rows, services: rows.services.map((s) => (s.id === row.id ? row : s)) });
  const setCompose = (row: ComposeRow, on: boolean) => onChange({ ...rows, compose: rows.compose.map((c) => (c === row ? { ...c, on } : c)) });
  const notes = found.notes.join(" ");

  return (
    <div className="flex flex-col gap-1 pb-3 ps-3 sm:ps-7">
      {services.length + compose.length > 0 && (
        <ul aria-label={`What ${found.repo} runs`} className="m-0 flex list-none flex-col p-0">
          {services.map((s) => (
            <Service key={s.id} row={s} onChange={setService} />
          ))}
          {compose.map((c) => (
            <li key={`${c.file}/${c.name}`} className="py-1.5">
              <label data-ui="new-repo" className="flex cursor-pointer items-center gap-3 px-2 py-1">
                <Checkbox checked={c.on} onCheckedChange={(on) => setCompose(c, on === true)} aria-label={`Run ${c.name} from ${c.file}`} />
                <span className="min-w-0 truncate text-base text-ink">{c.name}</span>
                <span data-ui="new-repo-type">docker</span>
                <span className="min-w-0 flex-1 truncate text-end text-sm text-ink-3">from {c.file}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {found.setup.map((s) => (
        <p key={s.to} className="m-0 flex items-center gap-2 px-2 text-sm text-ink-2">
          <TriangleAlert size={14} aria-hidden className="shrink-0 text-warning" />
          <span className="min-w-0 break-words">
            Before the first start, copy <code className="font-mono">{s.from}</code> to <code className="font-mono">{s.to}</code> and fill it in.
          </span>
        </p>
      ))}
      {notes && (
        <p className="m-0 truncate px-2 text-sm text-ink-3" title={notes}>
          {notes}
        </p>
      )}
    </div>
  );
}
