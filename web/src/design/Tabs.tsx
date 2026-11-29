import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { SlidingMark } from "./SlidingMark";

export type TabItem<T extends string> = { value: T; label: ReactNode; count?: number };

type Props<T extends string> = {
  /** What the tabs switch between, said to screen readers ("Levels"). */
  label: string;
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

/** Where the arrow keys, Home and End go from the tab at `at`, wrapping at the ends. */
function nextIndex(key: string, at: number, count: number): number {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return (at + (key === "ArrowRight" ? 1 : count - 1)) % count;
}

/**
 * Text tabs with the accent under the selected one: List / Map, All / Errors / Warnings.
 * One tab is in the tab order; the arrow keys, Home and End move between them.
 */
export function Tabs<T extends string>({ label, items, value, onChange, className }: Readonly<Props<T>>) {
  const list = useRef<HTMLDivElement>(null);
  const mark = useId();

  function onKey(e: KeyboardEvent) {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const at = items.findIndex((i) => i.value === value);
    const next = nextIndex(e.key, at, items.length);
    onChange(items[next].value);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div ref={list} role="tablist" tabIndex={-1} aria-label={label} onKeyDown={onKey} className={cn("inline-flex gap-5", className)}>
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <button key={item.value} type="button" role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1} onClick={() => onChange(item.value)} data-ui="tab" data-selected={selected || undefined}>
            {item.label}
            {item.count !== undefined && <span className="text-ink-3">{item.count}</span>}
            {selected && <SlidingMark id={mark} ui="tab-mark" />}
          </button>
        );
      })}
    </div>
  );
}
