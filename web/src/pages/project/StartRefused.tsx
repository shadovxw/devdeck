import { Button } from "@/components/ui/button";
import type { DoctorCheck } from "../../lib/types";

/** How many problems the toast names; Health lists them all. */
const SHOWN = 2;

/** What stopped a start, for the toast: each problem with what to do about it, then the way to Health. */
export function StartRefused({ checks, onOpenHealth }: Readonly<{ checks: DoctorCheck[]; onOpenHealth: () => void }>) {
  return (
    <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">
      {checks.slice(0, SHOWN).map((c) => (
        <p key={c.id} className="m-0">
          <span className="block text-ink-2">{c.title}</span>
          {[c.detail, c.fix?.[0]].filter(Boolean).join(" ")}
        </p>
      ))}
      {checks.length > SHOWN && <p className="m-0">And {checks.length - SHOWN} more.</p>}
      <Button variant="link" onClick={onOpenHealth} className="self-start px-0">
        Open Health
      </Button>
    </div>
  );
}
