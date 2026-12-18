import { flushSync } from "react-dom";

import { effectiveEffects, useUi } from "../store/ui";
import { useTheme, type Mode } from "../theme/store";

const INK_MS = 1000;

/** Whether the person or their system asks for less motion. */
const reducedMotion = () => useUi.getState().reduceMotion || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);

/**
 * Switches Light and Dark. With Effects Full (and no reduced motion) the new look spreads from where the
 * button is, like ink: the browser keeps a picture of the old page and the new one is shown through a mask
 * that grows from that point (/ink.svg, design/motion.css). Otherwise it is a plain cut.
 */
export function switchMode(next: Exclude<Mode, "system">, from?: { x: number; y: number }): void {
  const apply = () => useTheme.getState().setMode(next);
  const root = document.documentElement;
  const ink = effectiveEffects(useUi.getState().effects) === "full" && !reducedMotion() && typeof document.startViewTransition === "function";
  if (!ink || !from) {
    apply();
    return;
  }
  const { x, y } = from;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 2.8;
  // Named parts of the page (the page area, the sidebar) would each cross-fade on their own: for this
  // change everything is one picture (design/motion.css).
  root.dataset.themeSwitch = "";
  const transition = document.startViewTransition(() => flushSync(apply));
  void transition.ready.then(() => {
    root.animate(
      { maskSize: ["0px 0px", `${r}px ${r}px`], maskPosition: [`${x}px ${y}px`, `${x - r / 2}px ${y - r / 2}px`] },
      { duration: INK_MS, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
    );
  });
  void transition.finished.finally(() => {
    delete root.dataset.themeSwitch;
  });
}
