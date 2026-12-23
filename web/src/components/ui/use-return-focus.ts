import { useRef } from "react"

/**
 * For a dialog or sheet that opens without a Radix trigger: gives the focus back to what had it, or
 * to `fallback()` when that is gone (a menu item, a removed row). Spread onto the content.
 */
export function useReturnFocus(fallback?: () => HTMLElement | null) {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement as HTMLElement | null
    },
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault()
      const to = opener.current?.isConnected && opener.current !== document.body ? opener.current : fallback?.()
      to?.focus()
    },
  }
}
