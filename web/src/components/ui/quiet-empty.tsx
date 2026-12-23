import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription } from "@/components/ui/empty"
import { stagger } from "@/lib/motion"

/**
 * Empty, kind 2: set up, but nothing happening (no logs because the stack is stopped, no runs
 * today). No orb and no headline: one quiet mono line and, at most, one small action
 * (dev-plans/2026-11-21-portfolio-look §8d).
 */
export function QuietEmpty({ line, action }: Readonly<{ line: string; action?: { label: string; to?: string; onClick?: () => void } }>) {
  return (
    <Empty
      data-ui="quiet-empty"
      role="status"
      className="enter flex-1 flex-row flex-wrap justify-start gap-x-6 gap-y-3 p-0 py-14 text-start md:p-0 md:py-14"
      style={stagger(1)}
    >
      <EmptyDescription data-ui="quiet-line" className="m-0">
        {line}
      </EmptyDescription>
      {action?.to && (
        <Button asChild variant="secondary">
          <Link to={action.to} viewTransition>
            {action.label}
          </Link>
        </Button>
      )}
      {action?.onClick && !action.to && (
        <Button variant="secondary" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </Empty>
  )
}
