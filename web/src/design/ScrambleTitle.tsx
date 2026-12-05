import { useEffect, useState } from "react";

import { mayScramble, scrambled, SCRAMBLE_MS } from "./scramble";

/**
 * A page's title, settling into its words when the page opens (design/scramble.ts). The
 * words themselves are always in the page and in the accessible name; while it plays, the glyphs are
 * laid over them, so nothing around the title shifts. When motion is off it is plain text.
 */
export function ScrambleTitle({ text }: Readonly<{ text: string }>) {
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    if (!mayScramble()) return;
    const start = performance.now();
    let frame = 0;
    let raf = 0;
    const tick = (now: number) => {
      const progress = (now - start) / SCRAMBLE_MS;
      if (progress >= 1) {
        setShown(null);
        return;
      }
      setShown(scrambled(text, progress, frame++));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setShown(null);
    };
  }, [text]);

  if (shown === null) return <>{text}</>;
  return (
    <span className="relative inline-block whitespace-nowrap">
      <span className="invisible">{text}</span>
      <span aria-hidden className="absolute inset-0">
        {shown}
      </span>
    </span>
  );
}
