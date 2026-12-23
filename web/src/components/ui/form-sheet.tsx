import type { FormEvent, ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useReturnFocus } from "@/components/ui/use-return-focus"

type Props = {
  open: boolean
  onClose: () => void
  title: string
  description: ReactNode
  children: ReactNode
  /** With a submit the footer is Cancel and this primary button; without it, only Close. */
  submit?: { label: string; onSubmit: () => void; disabled?: boolean }
  /** For something that exists: a Remove button, apart from the other two. It should ask first. */
  onRemove?: () => void
  /** The change is being made: the sheet stays. */
  busy?: boolean
  /** Why the change was refused; the sheet stays open to show it. */
  error?: string
  /** Where the focus goes on close when what opened the sheet is gone. */
  returnFocus?: () => HTMLElement | null
}

/** A right-hand sheet for adding or editing: the body scrolls, the buttons stay at the bottom. */
export function FormSheet({ open, onClose, title, description, children, submit, onRemove, busy, error, returnFocus }: Readonly<Props>) {
  const focus = useReturnFocus(returnFocus)
  function send(e: FormEvent) {
    e.preventDefault()
    if (submit && !submit.disabled && !busy) submit.onSubmit()
  }
  return (
    <Sheet open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <SheetContent side="right" className="w-full gap-0 border-0 bg-surface-2 sm:max-w-md" {...focus}>
        <SheetHeader className="pe-12 pt-5">
          <SheetTitle className="text-lg text-ink">{title}</SheetTitle>
          <SheetDescription className="text-base leading-5 text-ink-3">{description}</SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={send} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-2">{children}</div>
          <SheetFooter className="flex-row flex-wrap justify-end">
            {error && (
              <p role="alert" className="m-0 basis-full text-base text-critical">
                {error}
              </p>
            )}
            {onRemove && (
              <Button variant="destructive" onClick={onRemove} disabled={busy} className="me-auto">
                Remove
              </Button>
            )}
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              {submit ? "Cancel" : "Close"}
            </Button>
            {submit && (
              <Button type="submit" disabled={submit.disabled || busy}>
                {submit.label}
              </Button>
            )}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
