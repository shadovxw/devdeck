import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The spot in the top bar, beside the sidebar button, where the page's breadcrumb is shown. */
export const CrumbSlot = createContext<HTMLElement | null>(null);

/** Shows its breadcrumb in the top bar; with no top bar around it (a test, say) it stays where it is. */
export function InTopBar({ children }: Readonly<{ children: ReactNode }>) {
  const slot = useContext(CrumbSlot);
  return slot ? createPortal(children, slot) : children;
}
