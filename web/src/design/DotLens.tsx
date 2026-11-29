import { colord, extend } from "colord";
import mixPlugin from "colord/plugins/mix";
import { useEffect, useRef, type RefObject } from "react";

import { effectiveEffects, useUi } from "../store/ui";
import { easeLens, GAP, lensDot, settled, type Box, type Lens } from "./dot-lens";
import { prefersReducedMotion } from "./EmptyOrb";

extend([mixPlugin]);

/** The theme's colours the dots use, read from the page (the theme writes them on <html>). */
function readColors() {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return { ink: get("--ink", "#0a0a0a"), primary: get("--primary", "#0b3d91"), critical: get("--critical", "#c62f2f") };
}

/** The box around an element in the canvas's own pixels, with some room. */
function boxIn(canvas: Element, el: Element | null | undefined): Box | undefined {
  if (!el) return undefined;
  const c = canvas.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { left: r.left - c.left - 16, top: r.top - c.top - 16, right: r.right - c.left + 16, bottom: r.bottom - c.top + 16 };
}

/**
 * Home's background: the dot grid on a 2D canvas, with a lens that follows the pointer and fades
 * out near the words (`keepClear`: each of its children). Our own canvas, not WebGL, so the orb
 * stays the page's one WebGL scene. Effects Off draws nothing, leaving the page's CSS grid;
 * Reduced effects or reduce motion draw one still frame. The frame loop runs only while the lens
 * is moving. Decorative.
 */
export function DotLens({ keepClear }: Readonly<{ keepClear?: RefObject<HTMLElement | null> }>) {
  const effects = useUi((s) => effectiveEffects(s.effects));
  const reduceMotion = useUi((s) => s.reduceMotion);
  const still = reduceMotion || effects === "reduced" || prefersReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let colors = readColors();
    let lens: Lens = { x: 0, y: 0, on: 0 };
    let target: Lens = { x: 0, y: 0, on: 0 };
    let frame = 0;
    let width = 0;
    let height = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      // Only the HTML parts: a drawing laid over the whole page (the menu's thread) is not words.
      const parts = lens.on > 0.01 ? Array.from(keepClear?.current?.children ?? []).filter((el) => el instanceof HTMLElement) : [];
      const words = parts.map((el) => boxIn(canvas, el));
      const left = Math.min(...words.map((b) => b?.left ?? Infinity));
      const box = words.length
        ? { left, top: Math.min(...words.map((b) => b?.top ?? Infinity)), right: Math.max(...words.map((b) => b?.right ?? 0)), bottom: Math.max(...words.map((b) => b?.bottom ?? 0)) }
        : undefined;
      for (let y = 1; y < height; y += GAP) {
        const tint = colord(colors.primary).mix(colors.critical, Math.min(1, y / height));
        for (let x = 1; x < width; x += GAP) {
          const dot = lensDot(x, y, lens, box);
          const color = dot.near > 0 ? colord(colors.ink).mix(tint, Math.min(1, dot.near * 3)) : colord(colors.ink);
          ctx.fillStyle = color.alpha(0.09 + dot.near * 0.75).toRgbString();
          ctx.beginPath();
          ctx.arc(dot.x, dot.y, 1 + dot.near * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const step = () => {
      lens = easeLens(lens, target);
      draw();
      frame = settled(lens, target) ? 0 : requestAnimationFrame(step);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    };

    const onMove = (e: PointerEvent) => {
      const c = canvas.getBoundingClientRect();
      const x = e.clientX - c.left;
      const y = e.clientY - c.top;
      if (lens.on < 0.02) lens = { x, y, on: lens.on };
      target = { x, y, on: 1 };
      wake();
    };
    const onLeave = () => {
      target = { ...target, on: 0 };
      wake();
    };

    resize();
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : undefined;
    sizes?.observe(canvas);
    // A theme change rewrites <html>'s style: take the new colours.
    const theme = new MutationObserver(() => {
      colors = readColors();
      draw();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    if (!still) {
      window.addEventListener("pointermove", onMove);
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
    return () => {
      cancelAnimationFrame(frame);
      sizes?.disconnect();
      theme.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [still, effects, keepClear]);

  if (effects === "off") return null;
  return <canvas ref={ref} data-ui="dot-lens" data-still={still || undefined} aria-hidden />;
}
