import { m } from "motion/react";

import { useInputMode } from "../lib/input-mode";
import { spring } from "../lib/motion";
import { useMotionLevel } from "../lib/use-motion-level";

/**
 * The mark under or behind the chosen one of a row of choices (a tab's underline, a segment's
 * fill). It is rendered inside whichever is chosen, with one shared id, so it slides from the
 * old place to the new one. Only with Effects Full, and as a cut for the keyboard. Its look is
 * the `data-ui` name it is given.
 *
 * The motion code it needs is loaded once, in the app shell. A loader of its own would be new
 * every time the mark moves, and the new mark would be there before the code, so it would jump.
 * Outside the shell it is simply drawn where it is.
 */
export function SlidingMark({ id, ui }: Readonly<{ id: string; ui: string }>) {
  const slides = useMotionLevel() === "full";
  const keyboard = useInputMode() === "keyboard";
  return (
    // Its size slides too: tabs and segments are as wide as their words.
    <m.span layoutId={slides ? id : undefined} transition={keyboard ? { duration: 0 } : spring.ui} aria-hidden data-ui={ui} />
  );
}
