import { EllipsisVertical } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type MenuItem = {
  label: string
  onSelect: () => void
  disabled?: boolean
  /** The last, risky choice ("Remove…"), drawn in the critical colour. */
  destructive?: boolean
}

type Props = {
  /** What the button is for, said to screen readers ("More actions"). */
  label: string
  items: MenuItem[]
  className?: string
}

/**
 * A small menu behind a "more" button, built on the shadcn dropdown-menu. It opens next to the
 * button in a portal, so a scrolling or clipping parent can't cut it off, and closes on Escape,
 * on a click outside and after a choice. The arrow keys move between its items.
 *
 * Clicks and keys inside it stop at the menu: the button often sits in something that reacts to
 * them, such as a table row.
 */
export function MoreMenu({ label, items, className }: Readonly<Props>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          className={className}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <EllipsisVertical size={16} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {items.map((item) => (
          <DropdownMenuItem
            key={item.label}
            disabled={item.disabled}
            variant={item.destructive ? "destructive" : "default"}
            onSelect={item.onSelect}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
