// A title that settles into its words (dev-plans/2026-12-05-ui-audit, stage 6): each letter
// shows machine glyphs until its turn, left to right. Pure, so a test can read it; the glyphs
// are picked from the position and the frame, not at random, so the same title always settles the same way.

const GLYPHS = "01<>/_-=+*#$%&";

/** How long a title takes to settle. Short: it plays on every page change. */
export const SCRAMBLE_MS = 420;

/** The title as it looks `progress` (0 to 1) of the way through: the first part is final, the rest glyphs. Spaces stay spaces. */
export function scrambled(text: string, progress: number, frame: number): string {
  if (progress >= 1) return text;
  const settled = Math.floor(text.length * Math.max(0, progress));
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    out += i < settled || c === " " ? c : GLYPHS[(i * 7 + frame * 13) % GLYPHS.length];
  }
  return out;
}

/** Whether a title may move now: Effects Full, motion not reduced, and no page's name is flying into it from Home. */
export function mayScramble(root: HTMLElement = document.documentElement): boolean {
  if (root.dataset.effects !== "full" || root.dataset.motion === "reduced" || "launch" in root.dataset) return false;
  return !(typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
