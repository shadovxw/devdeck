import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// The one button. Its look is in design/buttons.css; this names the variant and the size, so
// that a link, or a call site that wants only a class name, looks the same as <Button>.
// "outline" and the other sizes are the names shadcn's own parts use; they map onto ours.
const buttonVariants = cva("btn", {
  variants: {
    variant: {
      default: "btn-primary",
      secondary: "btn-secondary",
      outline: "btn-secondary",
      ghost: "btn-ghost",
      destructive: "btn-ghost btn-danger",
      link: "btn-link",
    },
    size: {
      default: "btn-md",
      sm: "btn-sm",
      xs: "btn-sm",
      lg: "btn-md",
      icon: "btn-md btn-icon",
      "icon-sm": "btn-sm btn-icon",
      "icon-xs": "btn-sm btn-icon",
      "icon-lg": "btn-md btn-icon",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
