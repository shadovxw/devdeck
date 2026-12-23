import * as React from "react"
import { cn } from "@/lib/utils"

type TableProps = Omit<React.ComponentProps<"table">, "aria-label"> & {
  /** The table's accessible name. */
  "aria-label": string
  /**
   * `default` is the one table, drawn by the stylesheet. `spaced` is a compact matrix whose rows are
   * separate tinted bars with a 2px gap (the Features grids): the page styles its own rows and cells,
   * so it carries no `data-ui="table"` look.
   */
  variant?: "default" | "spaced"
}

/**
 * The one table (dev-plans/2026-12-05-ui-audit): a mono upper-case head with a strong rule under
 * it, rows of at least 48px with a faint rule between them that lift on hover, and room for a row's
 * actions at the end. The look is in design/pieces.css (`data-ui="table"`), so the parts below carry
 * no styling of their own; pages mark what a cell is:
 *   data-cell="name"  the first cell: sentence type, medium, full ink
 *   data-cell="meta"  a path, branch, id or version: mono, soft ink
 * A row with `data-muted` is one that is not there (a repository not cloned yet).
 * Wide tables scroll sideways inside the wrapper.
 */
function Table({ className, variant = "default", ...props }: TableProps) {
  const spaced = variant === "spaced"
  return (
    <div data-slot="table-container" data-ui="table-wrap" className="min-w-0 overflow-x-auto">
      <table
        data-slot="table"
        data-ui={spaced ? "table-spaced" : "table"}
        className={cn("w-full", spaced ? "border-separate border-spacing-y-0.5 text-sm" : "border-collapse", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={className} {...props} />
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={className} {...props} />
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return <tfoot data-slot="table-footer" className={cn("font-medium", className)} {...props} />
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn("data-[state=selected]:bg-fill", className)} {...props} />
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return <th data-slot="table-head" className={className} {...props} />
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td data-slot="table-cell" className={className} {...props} />
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-ink-3", className)}
      {...props}
    />
  )
}

/**
 * A row's buttons, at the end of its last cell. They stay in the page and in the tab order, and sit
 * quiet until the row is hovered or has focus, so a table of sixty buttons is not sixty loud ones.
 */
function RowActions({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-ui="row-actions" className={cn("flex flex-wrap items-center justify-end gap-1.5", className)} {...props} />
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
  RowActions,
}
