import * as React from "react"
import { Tabs as TabsPrimitive } from "radix-ui"

import { SlidingMark } from "@/design/SlidingMark"
import { cn } from "@/lib/utils"

type Choice = { value: string; mark: string; change?: (value: string) => void }
const TabsContext = React.createContext<Choice>({ value: "", mark: "" })

type Props<T extends string> = Omit<
  React.ComponentProps<typeof TabsPrimitive.Root>,
  "value" | "defaultValue" | "onValueChange"
> & {
  value: T
  /** Leave out for tabs that only mark where you are, such as links that navigate. */
  onValueChange?: (value: T) => void
  /** One id for tabs that remount page to page, so the line slides between pages. */
  markId?: string
}

/**
 * Text tabs with the accent line under the open one (design/looks.css): List / Map, All / Errors.
 * Always controlled. One tab is in the tab order; the arrow keys, Home and End move between them.
 */
function Tabs<T extends string>({ className, value, onValueChange, markId, ...props }: Readonly<Props<T>>) {
  const own = React.useId()
  const change = onValueChange as ((value: string) => void) | undefined
  return (
    <TabsContext.Provider value={{ value, mark: markId ?? own, change }}>
      <TabsPrimitive.Root
        data-slot="tabs"
        value={value}
        onValueChange={change}
        className={cn("group/tabs", className)}
        {...props}
      />
    </TabsContext.Provider>
  )
}

/** `aria-label` says what the tabs switch between ("Levels"). */
function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { "aria-label": string }) {
  return <TabsPrimitive.List data-slot="tabs-list" className={cn("inline-flex gap-5", className)} {...props} />
}

function TabsTrigger({
  className,
  children,
  value,
  asChild,
  onClick,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const tabs = React.useContext(TabsContext)
  const selected = tabs.value === value
  const mark = selected && <SlidingMark id={tabs.mark} ui="tab-mark" />
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      data-ui="tab"
      value={value}
      asChild={asChild}
      // Radix opens a tab on mouse down; a click that comes without one (a screen reader's, a touch) opens it too.
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented && !selected) tabs.change?.(value)
      }}
      className={cn("disabled:cursor-default disabled:opacity-50", className)}
      {...props}
    >
      {asChild && React.isValidElement<{ children?: React.ReactNode }>(children)
        ? React.cloneElement(children, undefined, children.props.children, mark)
        : (
          <>
            {children}
            {mark}
          </>
        )}
    </TabsPrimitive.Trigger>
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
