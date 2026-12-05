import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/utils";

type Props = Omit<ComponentPropsWithoutRef<"table">, "aria-label"> & {
  /** The table's accessible name. */
  label: string;
  children: ReactNode;
};

/**
 * The one table (dev-plans/2026-12-05-ui-audit): a mono upper-case head with a strong rule under
 * it, rows of at least 48px with a faint rule between them that lift on hover, and room for a row's
 * actions at the end. The look is in design/pieces.css (`data-ui="table"`); pages write plain
 * `<thead>`, `<tr>`, `<th>` and `<td>` and mark what a cell is:
 *   data-cell="name"  the first cell: sentence type, medium, full ink
 *   data-cell="meta"  a path, branch, id or version: mono, soft ink
 * A row with `data-muted` is one that is not there (a repository not cloned yet).
 * Wide tables scroll sideways inside the wrapper.
 */
export function DataTable({ label, className, children, ...rest }: Readonly<Props>) {
  return (
    <div data-ui="table-wrap" className="min-w-0 overflow-x-auto">
      <table data-ui="table" aria-label={label} className={cn("w-full border-collapse", className)} {...rest}>
        {children}
      </table>
    </div>
  );
}

/**
 * A row's buttons, at the end of its last cell. They stay in the page and in the tab order, and sit
 * quiet until the row is hovered or has focus, so a table of sixty buttons is not sixty loud ones.
 */
export function RowActions({ className, ...rest }: Readonly<ComponentPropsWithoutRef<"div">>) {
  return <div data-ui="row-actions" className={cn("flex flex-wrap items-center justify-end gap-1.5", className)} {...rest} />;
}
