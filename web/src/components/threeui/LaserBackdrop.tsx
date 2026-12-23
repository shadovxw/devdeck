import { useEffect, useRef, useState } from "react";

import { effectiveEffects, useUi } from "../../store/ui";
import { LaserCollection } from "./shaders/laser/LaserCollection";
import "./shaders/threeui.css";

/** Slow enough to be barely noticed: the beam's pulses take about 12 s, its drift about a minute. */
const DRIFT_SPEED = 0.2;
/** How long the effect runs before a static wallpaper is held, so its first frame is drawn. */
const SETTLE_MS = 1500;

/** Whether the person's system asks for less motion. */
function useSystemReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * ThreeUI's Matrix Junction as the page wallpaper (variant "matrix-field").
 *
 * It is a still picture by default: a monitoring page should not move unless something needs you.
 * Only with Effects on (and no reduced-motion setting, in devdeck or the system) it drifts slowly.
 * A still wallpaper is held, not redrawn, so it costs no GPU.
 *
 * It sits behind the app and takes no pointer events, so while it moves the page relays pointer
 * moves into the effect's iframe to keep the lightning following the cursor.
 */
export function LaserBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  const effects = effectiveEffects(useUi((s) => s.effects));
  const reduceMotion = useUi((s) => s.reduceMotion);
  const systemReduced = useSystemReducedMotion();
  const moving = effects === "full" && !reduceMotion && !systemReduced;

  // Holds or releases the animation once the iframe exists, and again whenever the choice changes.
  useEffect(() => {
    let seenAt = 0;
    let frame: Element | null = null;
    let sent: boolean | null = null;
    const timer = window.setInterval(() => {
      const iframe = host.current?.querySelector("iframe");
      if (!iframe) return;
      if (iframe !== frame) {
        frame = iframe;
        seenAt = performance.now();
        sent = null;
      }
      if (sent === moving || performance.now() - seenAt < SETTLE_MS) return;
      // The frame is sandboxed without an origin, so "*" is the only target that reaches it. Nothing private is sent.
      // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
      iframe.contentWindow?.postMessage({ type: "devdeck-motion", paused: !moving }, "*");
      sent = moving;
    }, 300);
    return () => window.clearInterval(timer);
  }, [moving]);

  useEffect(() => {
    if (!moving) return undefined;
    let frame = 0;
    let x = 0;
    let y = 0;
    const send = () => {
      frame = 0;
      // As above: a frame without an origin, and only the pointer's place is sent.
      // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
      host.current?.querySelector("iframe")?.contentWindow?.postMessage({ type: "devdeck-pointer", x, y }, "*");
    };
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(send);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [moving]);

  return (
    <div ref={host} data-ui="wallpaper" aria-hidden="true" className="pointer-events-none fixed -inset-8 -z-10 opacity-40 blur-sm">
      <LaserCollection speed={DRIFT_SPEED} size={1} length={1} density={1} opacity={1} hue={0} saturation={1} brightness={1} />
    </div>
  );
}
