// The tracker's entry (src/tracker/devdeck.tsx), as devdeck's code sees it.
// See src/pages/TrackerPage.tsx.
declare module "@tracker" {
  import type { ComponentType } from "react";
  const DevdeckTracker: ComponentType;
  export default DevdeckTracker;
}
