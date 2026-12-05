import { useCallback, useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { MiniOrb, supportsWebGL } from "../design/EmptyOrb";
import { useBusy, useErrors } from "../design/world/signals";
import { useLink } from "../lib/use-server-link";
import { effectiveEffects, useUi } from "../store/ui";

/**
 * Loads the small orb's code ahead of the first change away from Home, so it is there to
 * receive the big orb's flight.
 */
export function preloadTopOrb(): void {
  if (supportsWebGL()) void import("../design/orb/MiniCanvas").catch(() => undefined); // it loads again when shown
}

function Live() {
  const { pathname } = useLocation();
  const busy = useBusy(pathname);
  const reconnecting = useLink().view === "reconnecting";
  const ring = useRef<HTMLSpanElement>(null);

  /** One ring in a status colour, then back to rest. */
  const pulse = useCallback((colour: "critical" | "warning") => {
    const el = ring.current;
    if (!el || document.documentElement.dataset.effects !== "full" || document.documentElement.dataset.motion === "reduced") return;
    el.style.color = `var(--${colour})`;
    el.animate?.([{ opacity: 0, transform: "scale(0.7)" }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: "scale(1.15)" }], { duration: 700, easing: "ease-out" });
  }, []);

  useErrors(useCallback(() => pulse("critical"), [pulse]));
  useEffect(() => {
    if (reconnecting) pulse("warning");
  }, [reconnecting, pulse]);

  return (
    <span data-ui="top-orb" data-busy={busy || undefined} aria-hidden>
      {/* The mini orb as it is, drawn at its own size and scaled down. */}
      <span data-ui="top-orb-scale">
        <MiniOrb variant="plain" fallback={null} />
      </span>
      <span ref={ring} data-ui="top-orb-ring" />
    </span>
  );
}

/**
 * The orb on every page but Home (dev-plans/2026-11-29-cyber-ui): a small one in the top bar,
 * where Home's big one flies to and from. It brightens while devdeck works, and rings once for a
 * failure (red) or a lost server (the warning colour). Decorative; not there with Effects off,
 * without WebGL or during the launch intro.
 */
export function TopOrb() {
  const off = useUi((s) => effectiveEffects(s.effects) === "off");
  const introPlaying = useUi((s) => s.introPlaying);
  if (off || introPlaying || !supportsWebGL()) return null;
  return <Live />;
}
