import { lazy, Suspense } from "react";

// The tracker (src/tracker, ported from Focalboard) is loaded only when opened.
// "@tracker" is a Vite alias for src/tracker/devdeck.tsx; TypeScript sees the
// stub in src/types/tracker.d.ts, so the ported code is checked by its own
// tsconfig (tsconfig.tracker.json), not this one.
const DevdeckTracker = lazy(() => import("@tracker"));

export function TrackerPage() {
  return (
    <Suspense fallback={null}>
      <DevdeckTracker />
    </Suspense>
  );
}
