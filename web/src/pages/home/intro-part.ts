import type { CSSProperties } from "react";

/**
 * A part of Home that waits for the launch intro and then fades in, in this order
 * (dev-plans/2026-11-28-home-split-index, H2; pieces.css). `slide` comes in from the right;
 * `fade` stays put, for the parts that are placed by their own transform. Without the intro the
 * attributes do nothing.
 */
export const introPart = (order: number, how: "slide" | "fade" = "slide", style?: CSSProperties) => ({
  "data-intro-part": how,
  style: { ...style, "--part": order } as CSSProperties,
});
