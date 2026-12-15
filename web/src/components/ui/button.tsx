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

// "plain" is a button with no button look: a clickable row, a tab-like label or a text link that
// sets its own classes. It still gets the type, the data hooks and the disabled handling.
type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]> | "plain"

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  type,
  ...props
}: Omit<React.ComponentProps<"button">, "type"> &
  Omit<VariantProps<typeof buttonVariants>, "variant"> & {
    variant?: ButtonVariant
    asChild?: boolean
    type?: "button" | "submit" | "reset"
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={variant === "plain" ? undefined : size}
      // A button in a form must not submit it by accident: say "submit" where it should.
      {...(asChild ? {} : { type: type ?? "button" })}
      className={variant === "plain" ? className : cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
