import * as React from "react"
import { cn } from "@/lib/utils"

// The same look as Input (components/ui/input.tsx): --fill background, no border, square, the
// global focus outline. Its height is `rows` (or a page's own), and it can be pulled taller.
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-16 w-full resize-y bg-fill px-3 py-2 text-base text-ink transition-colors outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-ink-3 hover:bg-fill-hover disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:outline-2 aria-invalid:outline-critical",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
