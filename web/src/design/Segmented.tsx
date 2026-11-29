import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SegmentOption<T extends string> = { id: T; label: ReactNode; icon?: LucideIcon };

type Props<T extends string> = {
  /** What is being chosen, said to screen readers ("Mode"). */
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

/** A short list of choices side by side, one of which is on (design/buttons.css). */
export function Segmented<T extends string>({ label, options, value, onChange, className }: Readonly<Props<T>>) {
  return (
    <fieldset aria-label={label} data-ui="segmented" className={cn("segmented", className)}>
      {options.map(({ id, label: text, icon: Icon }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className="segment">
          {Icon && <Icon aria-hidden />}
          {text}
        </button>
      ))}
    </fieldset>
  );
}
