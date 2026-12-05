import { lazy, Suspense, type ComponentType } from "react";

import { useMotionLevel } from "../../lib/use-motion-level";
import { useUi } from "../../store/ui";
import { supportsWebGL } from "../EmptyOrb";

// The world and three.js load only when the world shows. It is only decoration, so if they
// can't be loaded the app goes on without it.
const WorldStage = lazy<ComponentType<{ still: boolean }>>(() => import("./WorldStage").catch(() => ({ default: () => null })));

/**
 * The world behind every page (dev-plans/2026-11-29-cyber-ui). With Effects Full it moves,
 * with Reduced it is one still frame; with Effects Off, reduced motion or no WebGL there is
 * none, and the page keeps its own still dot grid. It waits for the launch intro to finish, so
 * the intro and the first paint after it are never held up.
 */
export function World() {
  const level = useMotionLevel();
  const introPlaying = useUi((s) => s.introPlaying);
  if (introPlaying || level === "off" || !supportsWebGL()) return null;
  return (
    <Suspense fallback={null}>
      <WorldStage still={level === "reduced"} />
    </Suspense>
  );
}
