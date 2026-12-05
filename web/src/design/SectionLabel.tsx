import { createElement, type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

/**
 * The classes of a table's column head: the same mono, upper-case label as a SectionLabel, so a
 * table and the panel around it speak in one voice. Use with a `border-b border-line-strong` row.
 */
export const columnHead = "px-4 py-2 text-start font-mono text-label font-medium uppercase tracking-(--track-label) text-ink-3";

type Props = ComponentPropsWithoutRef<"div"> & {
  /** The element: a heading, a field's label (with `htmlFor`), or a plain block by default. */
  as?: "div" | "span" | "h2" | "h3" | "h4" | "label";
  htmlFor?: string;
};

/**
 * One small upper-case mono label (dev-plans/2026-12-05-ui-audit): what names a section, a field
 * or a group. One component and one tracking (`--track-label`), so no page types its own. Its
 * look is in design/pieces.css, shared with a Panel's heading.
 */
export function SectionLabel({ as = "div", className, ...rest }: Readonly<Props>) {
  return createElement(as, { "data-ui": "section-label", className: cn("m-0", className), ...rest });
}
