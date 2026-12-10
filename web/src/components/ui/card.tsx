import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * The card: a block of a page, set apart by the theme's card colour. No border, no shadow, the top
 * right corner cut and an accent tick at the top left. The look is in design/pieces.css, found by
 * the data-ui hooks below.
 */
function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section data-slot="card" data-ui="panel" className={cn("min-w-0", className)} {...props} />
}

/** The mono label row on top: the title at the left, an action at the right. */
function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      data-ui="panel-head"
      className={cn("flex items-baseline justify-between gap-4", className)}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("m-0", className)} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("text-sm text-ink-3", className)} {...props} />
}

/** A link or button at the right of the heading. */
function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("shrink-0", className)} {...props} />
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn(className)} {...props} />
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("mt-3 flex items-center", className)} {...props} />
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent }
