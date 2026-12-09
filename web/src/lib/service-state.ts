import type { ServiceState } from "./types";

/** States in which there is something to stop (a process, a build, a wait). */
export const stoppable: ServiceState[] = ["waiting", "building", "starting", "ready", "restarting"];

/** States in which there is something to start (it was stopped, failed or never got to start). */
export const startable: ServiceState[] = ["stopped", "failed", "blocked"];
