import { LazyMotion, m } from "motion/react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode } from "react";

import { cardPop, cardSpring } from "../../lib/motion";

/**
 * How much the cards may move: full springs a little past and back (and the cards bounce in on arrival),
 * reduced settles without passing, still changes at once (Effects off, or the OS asks for reduced motion).
 */
export type CardMotion = "full" | "reduced" | "still";

/** Tall cards: height over width. */
export const ASPECT = 1.45;
/** Narrower than this, the cards stand straight in a row that scrolls sideways. */
export const STRIP_BELOW = 680;
/** How much larger an expanded card is than one at rest. */
export const SCALE = 1.18;
/** The clear space between neighbours, in card widths. Wide enough for an expanded card to grow into. */
export const GAP = 0.16;

export const MAX_CARD = 260;
export const MIN_CARD = 180;
/** The most cards in a row before a wider page starts another. */
const ROW_SIZE = 6;
/** How far an expanded card reaches past its place on each side, in its own size. */
const GROW = (SCALE - 1) / 2;
/** How far the expanded card rises, in card widths. */
const LIFT = 0.04;

/** How many cards fit in a row on a page this wide, at the smallest size. */
export function rowSizeFor(width: number): number {
  return Math.min(ROW_SIZE, Math.max(1, Math.floor((width + MIN_CARD * GAP) / (MIN_CARD * (1 + GAP)))));
}

/** The card's width for the space there is, with this many cards in the fullest row. */
export function cardWidthFor(width: number, count: number): number {
  return Math.min(MAX_CARD, Math.max(MIN_CARD, width / (count * (1 + GAP))));
}

/** Where a card stands: resting is straight and scaled down into its place; expanded is full size and a little up. */
export function poseFor(expanded: boolean, card: number) {
  if (expanded) return { y: -card * LIFT, rotate: 0, scale: 1 };
  return { y: 0, rotate: 0, scale: 1 / SCALE };
}

const chunk = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

const loadFeatures = () => import("../../lib/motion-features").then((mod) => mod.default);

/**
 * The part of a card that moves. It has its own layer while it moves, and not once it rests, so the
 * browser then draws it sharp again.
 */
function Pose({ to, motion, children }: Readonly<{ to: ReturnType<typeof poseFor>; motion: CardMotion; children: ReactNode }>) {
  const ref = useRef<HTMLDivElement>(null);
  const layer = (on: boolean) => {
    if (ref.current) ref.current.style.willChange = on ? "transform" : "";
  };
  return (
    <m.div
      ref={ref}
      data-ui="fan-pose"
      className="h-full w-full"
      initial={false}
      animate={to}
      transition={{ ...cardSpring[motion], scale: cardPop[motion] }}
      onAnimationStart={() => layer(true)}
      onAnimationComplete={() => layer(false)}
    >
      {children}
    </m.div>
  );
}

/**
 * Which card is expanded (null for none): the one under a mouse or pen, else the one with the keyboard's
 * focus. A finger has no hover, so a tap just opens.
 */
function useExpanded() {
  const [over, setOver] = useState<number | null>(null);
  const [keyed, setKeyed] = useState<number | null>(null);
  const point = (card: number) => (e: PointerEvent) => {
    // A held button is a press or a drag, not a hover.
    if (e.pointerType !== "touch" && e.buttons === 0) setOver(card);
  };
  return {
    expanded: over ?? keyed,
    pointer: (card: number) => ({
      onPointerEnter: point(card),
      onPointerMove: point(card),
      onPointerLeave: () => setOver((now) => (now === card ? null : now)),
    }),
    focus: (card: number) => ({
      onFocus: () => {
        if (document.documentElement.dataset.input === "keyboard") setKeyed(card);
      },
      onBlur: (e: FocusEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setKeyed(null);
      },
    }),
  };
}

type Props<T> = {
  items: T[];
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** A click (or Enter) on a card. */
  onOpen: (item: T) => void;
  label: string;
  motion: CardMotion;
};

/**
 * Cards tiled in a row, none over another, in the middle of the page (dev-plans/2026-12-15-matrix-backdrop;
 * it was an overlapping fan, after the look of React Bits' "Bounce Cards"; our own code). Each rests straight;
 * the one under the pointer or with the keyboard's focus rises and grows into the
 * gap beside it, and its sheet with the details slides up. Only transforms move, on springs, so nothing is
 * laid out again while it does. A click on any card opens it. On a narrow screen the cards stand straight in
 * a row that scrolls.
 */
export function CardFan<T>({ items, keyOf, renderItem, onOpen, label, motion }: Readonly<Props<T>>) {
  const rootRef = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(1024);
  const hover = useExpanded();

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    setWidth(el.clientWidth || 1024);
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width || 1024));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const strip = width < STRIP_BELOW;
  const perRow = rowSizeFor(width);
  const card = strip ? Math.min(MAX_CARD, width * 0.72) : cardWidthFor(width, Math.min(items.length, perRow));
  const height = card * ASPECT;

  return (
    <section
      ref={rootRef}
      aria-label={label}
      data-ui="fan"
      data-layout={strip ? "strip" : "tiles"}
      data-motion={motion}
      className="flex w-full min-w-0 flex-col justify-center"
      // Level with the middle of the page: what is left of the screen under the title and the bar.
      style={strip ? undefined : { minHeight: "calc(100svh - 14rem)" }}
    >
      {strip ? (
        <ul className="m-0 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-3">
          {items.map((item) => (
            <li key={keyOf(item)} data-ui="fan-card" data-key={keyOf(item)} className="flex-none snap-center" style={{ width: card, height }} onClick={() => onOpen(item)}>
              {renderItem(item)}
            </li>
          ))}
        </ul>
      ) : (
        <LazyMotion features={loadFeatures} strict>
          <div className="flex flex-col items-center" style={{ gap: card * GAP, paddingBlock: height * GROW + 24 }}>
            {chunk(items, perRow).map((row, r) => (
              <ul key={keyOf(row[0])} className="m-0 flex list-none justify-center p-0" style={{ gap: card * GAP }}>
                {row.map((item, i) => {
                  const place = r * perRow + i;
                  const open = hover.expanded === place;
                  return (
                    <li
                      key={keyOf(item)}
                      data-ui="fan-card"
                      data-key={keyOf(item)}
                      data-expanded={open || undefined}
                      className="relative flex-none cursor-pointer"
                      style={{ width: card, height, zIndex: open ? 2 : 1, "--i": place } as CSSProperties}
                      onClick={() => onOpen(item)}
                      {...hover.pointer(place)}
                      {...hover.focus(place)}
                    >
                      <Pose to={poseFor(open, card)} motion={motion}>
                        {/* Always the expanded size: only the pose's scale changes, so nothing inside is laid out again. */}
                        <div data-ui="fan-grow" className="absolute" style={{ inset: `${-height * GROW}px ${-card * GROW}px` }}>
                          {renderItem(item)}
                        </div>
                      </Pose>
                    </li>
                  );
                })}
              </ul>
            ))}
          </div>
        </LazyMotion>
      )}
    </section>
  );
}
