/**
 * The devdeck D (brand/logo-mark-dark.svg) as plain data, in its 320-unit box, shared by the SVG
 * logo (Logo.tsx) and the launch intro (intro/scene.ts). index.html carries a copy for the boot
 * splash. Its colours are the orb's: blue at the top running to red at the bottom.
 */
import { colord, extend } from "colord";
import mixPlugin from "colord/plugins/mix";

extend([mixPlugin]);

export const MARK_STEM = "M0 8L80 84V236L0 312Z";
export const MARK_RIBBON =
  "M12 0H195Q215 0 229 15L298 90Q320 115 320 165C320 250 260 320 185 320H12L92 244H185C250 244 280 190 270 173L175 76H92Z";
/** The part of the ribbon below the fold (clipped to the ribbon), and the crease along it. */
export const MARK_FOLD = "M0 212L262 168L320 138H340V340H0Z";
export const MARK_CREASE = "M262 168L320 138";
export const MARK_CHEVRON = "M118 128L152 160L118 192";
export const MARK_CURSOR = { x: 166, y: 186, width: 54, height: 16, rx: 2 };

/** The shades, each also a --mark-* token (design/tokens.css), which must mix the same way. */
export type Shade = "stem" | "from" | "mid" | "to" | "deep";

export function markShades(primary: string, critical: string): Record<Shade, string> {
  const mix = (a: string, b: string, k: number) => colord(a).mix(b, k).toHex();
  return {
    stem: mix(primary, "#000000", 0.6),
    from: primary,
    mid: mix(primary, critical, 0.6),
    to: critical,
    deep: mix(critical, "#000000", 0.5),
  };
}

type Gradient = { line: [number, number, number, number]; stops: [number, Shade][] };

export const MARK_GRADIENTS: Record<"stem" | "upper" | "lower", Gradient> = {
  stem: { line: [0, 8, 0, 312], stops: [[0, "stem"], [0.42, "from"], [1, "from"]] },
  upper: { line: [12, 0, 320, 0], stops: [[0, "from"], [0.45, "from"], [1, "mid"]] },
  lower: { line: [12, 0, 320, 0], stops: [[0, "mid"], [0.45, "to"], [0.72, "to"], [0.88, "deep"], [1, "deep"]] },
};
