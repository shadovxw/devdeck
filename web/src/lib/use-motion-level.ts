import { useSyncExternalStore } from "react";

import { prefersReducedMotion } from "../design/EmptyOrb";
import { effectiveEffects, useUi } from "../store/ui";
import { motionLevel, type MotionLevel } from "./motion";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia?.(QUERY);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** How much may move now. It follows the settings, and the system's own setting as it changes. */
export function useMotionLevel(): MotionLevel {
  const effects = useUi((s) => effectiveEffects(s.effects));
  const chosen = useUi((s) => s.reduceMotion);
  const system = useSyncExternalStore(subscribe, prefersReducedMotion);
  return motionLevel(effects, chosen || system);
}
