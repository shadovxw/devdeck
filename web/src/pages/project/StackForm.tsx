import { Input } from "@/components/ui/input";
import { countOn, type Rows } from "../../lib/found";
import { NAME_PATTERN } from "../../lib/new-project";
import type { FoundRepo } from "../../lib/types";
import { FoundServices } from "../workspaces/FoundServices";

type Props = {
  found: FoundRepo[];
  rows: Rows;
  onRows: (rows: Rows) => void;
  name: string;
  onName: (name: string) => void;
  /** Whether the project already has a stack with that name. */
  taken: boolean;
};

/** A new stack without YAML: what devdeck found in each of the project's repos, to tick, and its name. */
export function StackForm({ found, rows, onRows, name, onName, taken }: Readonly<Props>) {
  const nameOk = NAME_PATTERN.test(name);
  const count = countOn(rows, new Set(found.map((f) => f.repo)));
  const nothing = rows.services.length + rows.compose.length === 0;

  return (
    <div className="flex flex-col gap-4">
      {found.length > 0 && (
        <ul aria-label="Repos of this project" className="m-0 flex list-none flex-col gap-1 p-0">
          {found.map((f) => (
            <li key={f.repo}>
              <p className="m-0 truncate px-2 py-1.5 text-base font-medium text-ink">{f.repo}</p>
              <FoundServices found={f} rows={rows} onChange={onRows} />
            </li>
          ))}
        </ul>
      )}
      {nothing ? (
        <p className="m-0 text-base text-ink-3">devdeck found nothing to run here. You can write the run mode in the YAML tab.</p>
      ) : (
        <>
          <label className="flex flex-col gap-1.5 text-sm text-ink-3">
            Name
            <Input value={name} onChange={(e) => onName(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={!nameOk || taken} className="font-mono" />
          </label>
          {!nameOk && <p className="m-0 text-sm text-warning">Lower case letters, digits and dashes, starting with a letter.</p>}
          {taken && <p className="m-0 text-sm text-warning">This project already has a run mode called {name}.</p>}
          <p className="m-0 text-sm text-ink-3">{count > 0 ? `Starts ${count} ${count === 1 ? "service" : "services"}.` : "Tick at least one service."}</p>
        </>
      )}
    </div>
  );
}
