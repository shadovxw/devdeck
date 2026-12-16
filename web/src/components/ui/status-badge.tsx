import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { StatusDot, type Tone } from "@/components/ui/status-dot"
import type { ToolState } from "@/lib/types"

// Status is a round dot plus a word, never colour alone (dev-plans/02-frontend-design-system.md
// section 2.4): the dot carries the colour and the word stays black.
const look: Record<ToolState, { label: string; tone: Tone }> = {
  ok: { label: "Ready", tone: "good" },
  degraded: { label: "Degraded", tone: "warning" },
  outdated: { label: "Outdated", tone: "serious" },
  missing: { label: "Missing", tone: "critical" },
}

/** A tool's state as a badge: a dot and a word. It flashes once when the state changes. */
export function StatusBadge({ state, title }: Readonly<{ state: ToolState; title?: string }>) {
  const { label, tone } = look[state]

  // When the state changes, flash the badge once. A change in the first render is not a
  // change, so nothing flashes on load. (Adjusting state while rendering is React's
  // documented way to react to a prop change without an effect.)
  const [shown, setShown] = useState(state)
  const [flashes, setFlashes] = useState(0)
  if (shown !== state) {
    setShown(state)
    setFlashes((n) => n + 1)
  }

  return (
    <Badge
      // A new key restarts the one-shot flash animation.
      key={flashes}
      variant="ghost"
      title={title}
      className={`-mx-1.5 justify-start gap-2 px-1.5 text-base font-normal text-ink ${flashes > 0 ? "flash" : ""}`}
    >
      <StatusDot tone={tone} />
      {label}
    </Badge>
  )
}
