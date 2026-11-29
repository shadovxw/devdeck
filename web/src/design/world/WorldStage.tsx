import { useCallback, useEffect, useRef, type CSSProperties } from "react";
import { useLocation } from "react-router";

import { spring } from "../../lib/motion";
import { startLoop } from "../orb/loop";
import { cameraFor, HOME_CAMERA, LIGHT, PARALLAX_PX, PARTICLES, particleBudget, stepSpring, wrapGrid, type Camera, type Sprung } from "./maths";
import { createWorld, type World, type WorldColors } from "./scene";
import { useBusy, useErrors } from "./signals";

/** How many frames are timed before the particle count is looked at again. */
const TIMED = 90;

/** The accent and the scheme, from the theme's tokens. Not the orb's: those keep their own colours. */
function worldColors(): WorldColors {
  const css = getComputedStyle(document.documentElement);
  return { accent: css.getPropertyValue("--primary").trim() || "#3d8bff", dark: css.getPropertyValue("color-scheme").trim() !== "light" };
}

const rest = (value: number): Sprung => ({ value, speed: 0 });

/** Everything that changes from frame to frame, outside React. */
function startingState(at: Camera) {
  return {
    camera: { x: rest(at.x), y: rest(at.y), turn: rest(at.turn), depth: rest(at.depth) },
    /** Where the pointer is, from -1 to 1 across the window. */
    pointer: { x: 0, y: 0 },
    shift: { x: rest(0), y: rest(0) },
    /** Where the light is going: the part of the page with the focus, else the upper middle. */
    lamp: null as { x: number; y: number } | null,
    light: { x: rest(window.innerWidth / 2), y: rest(window.innerHeight * 0.38) },
    boost: rest(0),
    time: 0,
    count: PARTICLES.most as number,
    frames: 0,
    elapsed: 0,
  };
}

/**
 * The world behind every page: the launch intro's dot grid, particles in depth and one soft
 * light, mounted once and never remounted by a page change. Moving between pages moves the
 * camera (maths.ts); the pointer shifts the grid and the particles a few pixels; the light
 * drifts to what has the focus. Work makes it livelier and a failure tints it red once.
 *
 * `still` (Effects Reduced) draws one frame: no drift, no shifting and no light. On Home it
 * is out of sight and stopped: Home has its own scene. It also stops while the window is
 * hidden or not the one in use.
 */
export default function WorldStage({ still }: Readonly<{ still: boolean }>) {
  const { pathname } = useLocation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const pulse = useRef<HTMLDivElement>(null);
  // What the frame loop reads, kept up to date without restarting it.
  const live = useRef({ pathname, busy: false });
  const control = useRef<{ moved: () => void } | null>(null);

  const busy = useBusy(pathname);
  useEffect(() => {
    live.current.busy = busy;
  }, [busy]);

  useErrors(
    useCallback(() => {
      if (!still) pulse.current?.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 700, easing: "ease-out" });
    }, [still]),
  );

  // While the world is there, the page's own grid and solid top bar give way (looks.css). A
  // flag, not :has(), which the browser would check again at every change to the page.
  useEffect(() => {
    document.documentElement.dataset.world = "";
    return () => {
      delete document.documentElement.dataset.world;
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let world: World | null = null;
    try {
      world = createWorld(el, worldColors());
    } catch {
      world = null; // no context left to be had: the grid and the light still show
    }

    const s = startingState(still ? HOME_CAMERA : cameraFor(live.current.pathname));
    let stop: (() => void) | null = null;
    let away = false; // the window is not the one in use

    const place = () => {
      const camera: Camera = { x: s.camera.x.value, y: s.camera.y.value, turn: s.camera.turn.value, depth: s.camera.depth.value };
      const dx = s.shift.x.value;
      const dy = s.shift.y.value;
      if (grid.current) grid.current.style.transform = `translate3d(${wrapGrid(-camera.x * 18) + dx}px, ${wrapGrid(camera.y * 14) + dy}px, 0) scale(${1 + camera.depth * 0.025})`;
      el.style.transform = `translate3d(${dx * 0.6}px, ${dy * 0.6}px, 0)`;
      if (light.current) {
        light.current.style.transform = `translate3d(${s.light.x.value}px, ${s.light.y.value}px, 0) translate(-50%, -50%)`;
        light.current.style.opacity = String(LIGHT.resting + (1 - LIGHT.resting) * s.boost.value);
      }
      world?.draw({ time: s.time, camera, boost: s.boost.value });
    };

    const frame = (seconds: number) => {
      if (!still) {
        const to = cameraFor(live.current.pathname);
        for (const key of ["x", "y", "turn", "depth"] as const) s.camera[key] = stepSpring(s.camera[key], to[key], spring.camera, seconds);
        s.shift.x = stepSpring(s.shift.x, -s.pointer.x * PARALLAX_PX, spring.panel, seconds);
        s.shift.y = stepSpring(s.shift.y, -s.pointer.y * PARALLAX_PX, spring.panel, seconds);
        const lamp = s.lamp ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.38 };
        s.light.x = stepSpring(s.light.x, lamp.x, spring.camera, seconds);
        s.light.y = stepSpring(s.light.y, lamp.y, spring.camera, seconds);
        s.boost = stepSpring(s.boost, live.current.busy ? 1 : 0, spring.camera, seconds);
        s.time += seconds * (1 + 1.5 * s.boost.value);
        if (seconds > 0) {
          s.frames++;
          s.elapsed += seconds * 1000;
        }
        if (s.frames === TIMED) {
          s.count = particleBudget(s.count, s.elapsed / TIMED);
          world?.setCount(s.count);
          s.frames = 0;
          s.elapsed = 0;
        }
      }
      place();
    };

    /** Runs the loop only while there is someone to see it. */
    const sync = () => {
      const wanted = !away && live.current.pathname !== "/";
      if (wanted && !stop) {
        s.frames = 0;
        s.elapsed = 0;
        stop = startLoop({ frame, still, fps: 60 });
      } else if (!wanted && stop) {
        stop();
        stop = null;
      }
    };
    sync();
    // On Home nothing is drawn, and the first drawing compiles the shader. Drawn once while the
    // browser is idle, that cost doesn't fall inside the change away from Home.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const warm = stop ? null : idle(() => place());

    control.current = {
      moved: () => {
        s.lamp = null;
        // Home is the origin: leaving it, the camera sets out from there.
        if (live.current.pathname === "/" && !still) Object.assign(s.camera, startingState(HOME_CAMERA).camera);
        sync();
      },
    };

    const redraw = () => {
      world?.resize();
      place();
    };
    const onPointer = (e: PointerEvent) => {
      s.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      s.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onFocus = (e: FocusEvent) => {
      const box = (e.target as Element).closest?.('[data-ui="panel"]')?.getBoundingClientRect();
      s.lamp = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
    };
    const onBlur = () => {
      away = true;
      sync();
    };
    const onReturn = () => {
      away = false;
      sync();
    };
    // A theme change rewrites <html>'s style: take the new colours.
    const watch = new MutationObserver(() => {
      world?.setColors(worldColors());
      place();
    });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", redraw);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onReturn);
    if (!still) {
      window.addEventListener("pointermove", onPointer);
      document.addEventListener("focusin", onFocus);
    }

    return () => {
      control.current = null;
      if (warm !== null) cancelIdle(warm);
      stop?.();
      watch.disconnect();
      window.removeEventListener("resize", redraw);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("focusin", onFocus);
      world?.dispose();
    };
  }, [still]);

  useEffect(() => {
    live.current.pathname = pathname;
    control.current?.moved();
  }, [pathname]);

  return (
    <div data-ui="world" aria-hidden style={{ "--world-light": `${LIGHT.peak}%` } as CSSProperties}>
      <div ref={grid} data-ui="world-grid" />
      {!still && <div ref={light} data-ui="world-light" />}
      <div ref={pulse} data-ui="world-pulse" />
      <canvas ref={canvas} data-ui="world-canvas" />
    </div>
  );
}
