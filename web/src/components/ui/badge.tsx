import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

import type { Tone } from "@/components/ui/status-dot"

// Square and borderless (dev-plans/02-frontend-design-system.md): the pill look is gone,
// only status dots are round. pills.ts builds the action buttons on these variants.
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors aria-invalid:outline-2 aria-invalid:outline-critical [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary-hover",
        secondary: "bg-fill text-ink [a&]:hover:bg-fill-hover",
        destructive: "bg-critical text-white [a&]:hover:bg-critical/90",
        outline: "bg-fill text-ink [a&]:hover:bg-fill-hover",
        ghost: "text-ink-2 [a&]:hover:bg-fill [a&]:hover:text-ink",
        link: "text-link [a&]:hover:underline",
        // A status word in a thin box of its tone (design/pieces.css); set by the `tone` prop.
        tone: "bg-transparent text-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  tone,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean
    /** A status label: the word in a thin box of its status colour. The word carries the meaning, the colour only repeats it. */
    tone?: Tone
  }) {
  const Comp = asChild ? Slot.Root : "span"
  const look = tone ? "tone" : variant

  return (
    <Comp
      data-slot="badge"
      data-variant={look}
      data-tone={tone}
      className={cn(badgeVariants({ variant: look }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
