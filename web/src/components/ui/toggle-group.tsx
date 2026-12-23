import * as React from "react"
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui"

import { SlidingMark } from "@/design/SlidingMark"
import { cn } from "@/lib/utils"

type Choice = { value: string; mark: string }
const ToggleGroupContext = React.createContext<Choice>({ value: "", mark: "" })

type Props<T extends string> = Omit<
  React.ComponentProps<typeof ToggleGroupPrimitive.Root>,
  "type" | "value" | "defaultValue" | "onValueChange"
> & {
  /** What is being chosen, said to screen readers ("Mode"). */
  "aria-label": string
  value: T
  onValueChange: (value: T) => void
}

/**
 * A short list of choices side by side, one of which is on (design/buttons.css). One choice is
 * always on: pressing the chosen one again does nothing. The fill slides to the chosen item.
 */
function ToggleGroup<T extends string>({ className, value, onValueChange, children, ...props }: Readonly<Props<T>>) {
  const mark = React.useId()
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      data-slot="toggle-group"
      data-ui="segmented"
      value={value}
      onValueChange={(next) => next && onValueChange(next as T)}
      className={cn("segmented", className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ value, mark }}>{children}</ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
}

function ToggleGroupItem({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const choice = React.useContext(ToggleGroupContext)
  return (
    <ToggleGroupPrimitive.Item data-slot="toggle-group-item" value={value} className={cn("segment", className)} {...props}>
      {children}
      {choice.value === value && <SlidingMark id={choice.mark} ui="segment-fill" />}
    </ToggleGroupPrimitive.Item>
  )
}

export { ToggleGroup, ToggleGroupItem }
