import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"

/**
 * Empty, kind 3: a search or filter found nothing. No orb (moving here would only be noise):
 * how many, for what, and a way to clear it (dev-plans/2026-11-21-portfolio-look §8d).
 */
export function NoResults({ query, onClear }: Readonly<{ query: string; onClear: () => void }>) {
  return (
    <Empty
      data-ui="no-results"
      role="status"
      className="flex-row flex-wrap items-baseline justify-start gap-x-4 gap-y-1 p-0 py-8 text-start md:p-0 md:py-8"
    >
      <span>0 results for “{query}”</span>
      <Button variant="link" onClick={onClear}>
        Clear filter
      </Button>
    </Empty>
  )
}
