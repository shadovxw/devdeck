import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The type scale's own names (design/theme.css). Without this they read as colours, so
// "text-label text-ink-3" would lose its size.
const twMerge = extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: ["label", "title", "metric"] }] } } });

/** Joins class names and resolves Tailwind conflicts (the last one wins). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
