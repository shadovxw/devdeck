import { LevelMark } from "@/components/ui/level-mark";
import { Sparkline } from "@/components/ui/sparkline";
import { rateOf } from "../../lib/sparkline";
import type { LogGroup, LogSeries } from "../../lib/types";
import { Button } from "@/components/ui/button";

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (Number.isNaN(s)) return "";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

type Props = {
  groups: LogGroup[];
  selected: string | undefined;
  /** Picks a group (or, given the one already picked, lets go of it). */
  onSelect: (fingerprint: string | undefined) => void;
  now: number;
  /** How the errors were counted over the range, by fingerprint, and how long the range is. */
  series?: Map<string, LogSeries>;
  rangeSeconds?: number;
};

/** The kinds of error seen, most recent first: pick one to see only its lines. */
export function ErrorGroups({ groups, selected, onSelect, now, series, rangeSeconds }: Readonly<Props>) {
  if (groups.length === 0) {
    return <p className="m-0 text-sm text-ink-3">No errors so far.</p>;
  }
  return (
    <ul aria-label="Errors" className="m-0 flex max-h-40 list-none flex-col overflow-auto bg-inset p-1">
      {groups.map((g) => (
        <li key={g.fingerprint}>
          <Button
            variant="plain"
            aria-pressed={g.fingerprint === selected}
            onClick={() => onSelect(g.fingerprint === selected ? undefined : g.fingerprint)}
            className={`flex h-9 w-full min-w-0 items-center gap-3 px-3 text-start text-base transition-colors ${g.fingerprint === selected ? "bg-fill-hover" : "hover:bg-fill"}`}
          >
            <LevelMark level={g.level} />
            <span className="min-w-0 flex-1 truncate text-ink" title={g.message}>
              {g.message}
            </span>
            <span className="hidden shrink-0 truncate font-mono text-sm text-ink-3 md:inline">
              {g.service}
              {g.caller ? ` · ${g.caller}` : ""}
            </span>
            {series?.get(g.fingerprint) && <Sparkline counts={series.get(g.fingerprint)!.counts} width={72} height={20} tone="critical" area className="hidden md:inline" />}
            <span className="hidden shrink-0 text-sm text-ink-3 sm:inline">
              last {ago(g.last_seen, now)}
              {series?.get(g.fingerprint) && rangeSeconds ? ` · ${rateOf(series.get(g.fingerprint)!.total, rangeSeconds)}` : ""}
            </span>
            <span className="w-10 shrink-0 text-end tabular-nums text-ink-2">×{g.count.toLocaleString()}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
