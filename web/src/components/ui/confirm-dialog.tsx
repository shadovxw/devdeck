import type { ReactNode } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useReturnFocus } from "@/components/ui/use-return-focus"

type Props = {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description: ReactNode
  /** Something to fill in before agreeing, under the description. */
  children?: ReactNode
  confirmLabel: string
  /** The confirmation removes something: the button is drawn in the critical colour. */
  destructive?: boolean
  /** The change is being made: neither button answers, and the popup stays. */
  busy?: boolean
  /** Why the change was refused; the popup stays open to show it. */
  error?: string
  /** Where the focus goes on close when what opened the popup is gone. */
  returnFocus?: () => HTMLElement | null
}

/**
 * Asks before a change. It stays open after the confirm button, so the caller closes it when the
 * change has worked. Cancel and Escape call onClose.
 */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, children, confirmLabel, destructive, busy, error, returnFocus }: Readonly<Props>) {
  const focus = useReturnFocus(returnFocus)
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <AlertDialogContent {...focus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex min-w-0 flex-col gap-2 wrap-anywhere">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {error && (
          <p role="alert" className="m-0 text-base text-critical">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel variant="secondary" disabled={busy}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={busy}
            onClick={(e) => {
              e.preventDefault()
              onConfirm()
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
