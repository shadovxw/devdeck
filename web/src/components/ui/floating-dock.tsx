"use client";

import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type DockItem<T extends string> = {
  value: T;
  /** Said to screen readers, and shown under the icon on hover. */
  label: string;
  icon: ReactNode;
  /** A number shown after the label on hover: "Code · 20". */
  count?: number;
  /** Makes it a plain button that does this, not a tab: it is never selected and does not change the value. */
  onPress?: () => void;
  /** Lights a button in the "good" colour (something is running). */
  lit?: boolean;
  disabled?: boolean;
  /** Why it is disabled, shown as its title. */
  hint?: string;
};

// Sizes in px: an icon swells from BASE to PEAK as the pointer comes near (within REACH).
const BASE = 28;
const PEAK = 42;
const REACH = 110;
const GAP = 6;
const SPRING = { mass: 0.1, stiffness: 150, damping: 12 };

type Props<T extends string> = {
  /** What the dock switches between, said to screen readers. */
  label: string;
  items: DockItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

/**
 * A row of icons that swell toward the pointer, like a dock, working as tabs: one is selected, the
 * arrow keys move between them. The name of the one under the pointer comes down below it.
 * The row reserves the width of its widest swell, so nothing around it moves while it grows.
 */
export function FloatingDock<T extends string>({ label, items, value, onChange, className }: Readonly<Props<T>>) {
  const mouseX = useMotionValue(Infinity);
  const still = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const width = items.length * BASE + (items.length - 1) * GAP + (PEAK - BASE) * 2 + 8;

  function onKey(e: KeyboardEvent) {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const tabs = items.filter((i) => !i.onPress);
    const at = tabs.findIndex((i) => i.value === value);
    let next = (at + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = tabs.length - 1;
    onChange(tabs[next].value);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div style={{ width }} className={cn("flex justify-center", className)}>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        tabIndex={-1}
        data-ui="dock"
        onKeyDown={onKey}
        onMouseMove={(e) => mouseX.set(e.clientX)}
        onMouseLeave={() => mouseX.set(Infinity)}
        style={{ gap: GAP, height: PEAK }}
        className="flex items-center"
      >
        {items.map((item) => (
          <DockIcon key={item.value} item={item} selected={item.value === value} mouseX={mouseX} still={Boolean(still)} onSelect={() => onChange(item.value)} />
        ))}
      </div>
    </div>
  );
}

function DockIcon<T extends string>({ item, selected, mouseX, still, onSelect }: Readonly<{ item: DockItem<T>; selected: boolean; mouseX: MotionValue<number>; still: boolean; onSelect: () => void }>) {
  const ref = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);

  // How far the pointer is from this icon's middle.
  const distance = useTransform(mouseX, (x) => {
    const box = ref.current?.getBoundingClientRect();
    return box ? x - box.x - box.width / 2 : Infinity;
  });
  const size = useSpring(useTransform(distance, [-REACH, 0, REACH], [BASE, PEAK, BASE]), SPRING);
  const iconSize = useSpring(useTransform(distance, [-REACH, 0, REACH], [16, 24, 16]), SPRING);

  return (
    <motion.button
      ref={ref}
      type="button"
      role={item.onPress ? "button" : "tab"}
      aria-selected={item.onPress ? undefined : selected}
      aria-label={item.label}
      title={item.hint}
      disabled={item.disabled}
      tabIndex={item.onPress || selected ? 0 : -1}
      onClick={item.onPress ?? onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      style={still ? { width: BASE, height: BASE } : { width: size, height: size }}
      className={cn("relative flex shrink-0 items-center justify-center rounded-[6px] transition-colors", item.lit ? "text-good" : selected ? "text-ink" : "text-ink-3", "hover:text-primary focus-visible:text-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45")}
    >
      <motion.span style={still ? { width: 16, height: 16 } : { width: iconSize, height: iconSize }} className="flex items-center justify-center [&>svg]:size-full">
        {item.icon}
      </motion.span>
      {selected && !item.onPress && <span aria-hidden className="absolute -bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary" />}
      <AnimatePresence>
        {hovered && (
          <motion.span
            initial={{ opacity: 0, y: -6, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: -2, x: "-50%" }}
            className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 w-fit whitespace-pre rounded-[3px] bg-ink px-2 py-0.5 font-mono text-[10px] uppercase tracking-(--track-label) text-bg"
          >
            {item.label}
            {item.count !== undefined && ` · ${item.count}`}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
