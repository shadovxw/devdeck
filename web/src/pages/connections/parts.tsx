import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** A block of the page: a title with a status or action beside it, a line of help, then its content. */
export function Section({ title, hint, aside, children }: Readonly<{ title: string; hint?: string; aside?: ReactNode; children: ReactNode }>) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-ctl bg-inset p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-64 flex-1">
          <h2 className="m-0 flex items-center gap-3 text-base font-medium text-ink">{title}</h2>
          {hint && <p className="m-0 mt-1 text-sm text-ink-3">{hint}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * A state as a pill with no fill and a green border with a dot when it is fine, a red border with a triangle when it is not.
 * The shape and the word say it too, so the colour is never the only sign.
 */
export function Status({ ok, children }: Readonly<{ ok: boolean; children: ReactNode }>) {
  const tone = ok ? "var(--good)" : "var(--critical)";
  return (
    <Badge variant="outline" className="h-6 gap-1.5 bg-transparent px-2.5 text-sm font-medium text-ink" style={{ borderColor: tone }}>
      <svg width="9" height="9" viewBox="0 0 12 12" aria-hidden className="shrink-0">
        {ok ? <circle cx="6" cy="6" r="4.5" fill={tone} /> : <path d="M6 1.2 11 10.2H1Z" fill={tone} />}
      </svg>
      {children}
    </Badge>
  );
}

/** Opens a row's sheet: a see-through pill with a border. */
export function OpenPill({ label, onClick }: Readonly<{ label: string; onClick: () => void }>) {
  return (
    <Button variant="plain" aria-label={label} onClick={onClick} className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-transparent px-3 text-sm whitespace-nowrap text-ink-2 transition-colors hover:border-accent hover:text-ink">
      Open <span aria-hidden>→</span>
    </Button>
  );
}

/** A state as a word with a shape, never colour alone; an amber triangle when something is missing. */
export function Mark({ ok, children }: Readonly<{ ok: boolean; children: ReactNode }>) {
  const tone = ok ? "var(--good)" : "var(--warning)";
  return (
    <span className="inline-flex items-center gap-2 text-base text-ink-2">
      <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden className="shrink-0">
        {ok ? <circle cx="6" cy="6" r="4.5" fill={tone} /> : <path d="M6 1.2 11 10.2H1Z" fill={tone} />}
      </svg>
      {children}
    </span>
  );
}
