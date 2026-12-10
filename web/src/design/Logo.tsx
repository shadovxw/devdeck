import { useId } from "react";

import { MARK_CHEVRON, MARK_CREASE, MARK_CURSOR, MARK_FOLD, MARK_GRADIENTS, MARK_RIBBON, MARK_STEM } from "./mark";

// The devdeck mark (shapes in mark.ts, which the launch intro builds too). It is drawn in the
// --mark-* tokens, the orb's blue-to-red shades; a .mark-under rule (see boot.css) can animate
// the cursor. index.html carries the same markup for the boot splash, so keep the two in step.
export function Logo({ className, title = "devdeck" }: { className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      className={className}
      viewBox="-8 -8 336 336"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <defs>
        {Object.entries(MARK_GRADIENTS).map(([name, { line, stops }]) => (
          <linearGradient key={name} id={`${id}${name}`} x1={line[0]} y1={line[1]} x2={line[2]} y2={line[3]} gradientUnits="userSpaceOnUse">
            {stops.map(([at, shade]) => (
              <stop key={at} offset={at} stopColor={`var(--mark-${shade})`} />
            ))}
          </linearGradient>
        ))}
        <clipPath id={`${id}clip`}>
          <path d={MARK_RIBBON} />
        </clipPath>
      </defs>
      <path d={MARK_STEM} fill={`url(#${id}stem)`} />
      <path d={MARK_RIBBON} fill={`url(#${id}upper)`} />
      <g clipPath={`url(#${id}clip)`}>
        <path d={MARK_FOLD} fill={`url(#${id}lower)`} />
        <path d={MARK_CREASE} stroke="#ffffff" strokeOpacity=".28" strokeWidth="2" />
      </g>
      <path d={MARK_CHEVRON} fill="none" stroke="var(--mark-prompt)" strokeWidth="17" strokeLinecap="square" />
      <rect className="mark-under" {...MARK_CURSOR} fill="var(--mark-under)" />
    </svg>
  );
}
