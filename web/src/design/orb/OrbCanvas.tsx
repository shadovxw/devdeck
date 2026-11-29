import { useEffect, useRef } from "react";

import { readOrbColors, type OrbState } from "./model";
import { createOrb, type Orb } from "./scene";

// Read from the theme in model.ts (no three.js there), so the launch intro can use it too.
export { readOrbColors };

/** The orb's canvas. Loaded lazily by EmptyOrb, so three.js is its own chunk. */
export default function OrbCanvas({ state, still, className, maxPixelRatio }: Readonly<{ state: OrbState; still: boolean; className?: string; maxPixelRatio?: number }>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const orb = useRef<Orb | null>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    orb.current = createOrb(el, { state, colors: readOrbColors(), still, maxPixelRatio });
    // A theme change rewrites <html>'s style: take the new colours.
    const watch = new MutationObserver(() => orb.current?.setColors(readOrbColors()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    return () => {
      watch.disconnect();
      orb.current?.dispose();
      orb.current = null;
    };
    // state is applied below without rebuilding the scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, maxPixelRatio]);

  useEffect(() => {
    orb.current?.setState(state);
  }, [state]);

  // Decorative: the box around it (EmptyOrb) is aria-hidden.
  return <canvas ref={canvas} className={className} />;
}
