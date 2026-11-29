/** What the world takes from the app: whether devdeck is working, and when something fails. */
import { useIsFetching, useIsMutating, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { useRuns } from "../../lib/queries";
import { isProblem } from "../../lib/runs";

/**
 * Whether devdeck is doing something someone asked for: a write that is under way, a stack
 * starting or stopping, or Doctor checking while Health is open. Reads on a timer don't count
 * (the sidebar's health dot runs Doctor on one), or the world would never rest.
 */
export function useBusy(pathname: string): boolean {
  const writing = useIsMutating();
  const checking = useIsFetching({ queryKey: ["doctor"] });
  const moving = (useRuns().data ?? []).some((r) => r.state === "starting" || r.state === "stopping");
  return writing > 0 || moving || (pathname === "/doctor" && checking > 0);
}

/**
 * Calls `onError` once for each new failure: a write that fails, or one more service failing,
 * blocked or restarting. Failed reads don't count: they repeat for as long as the server is away.
 */
export function useErrors(onError: () => void): void {
  const client = useQueryClient();
  const latest = useRef(onError);
  useEffect(() => {
    latest.current = onError;
  });

  useEffect(
    () =>
      client.getMutationCache().subscribe((event) => {
        if (event.type === "updated" && event.action.type === "error") latest.current();
      }),
    [client],
  );

  const runs = useRuns().data;
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!runs) return;
    const problems = runs.reduce((n, r) => n + r.services.filter(isProblem).length, 0);
    // What was already failing when the page opened is not news.
    if (seen.current !== null && problems > seen.current) latest.current();
    seen.current = problems;
  }, [runs]);
}
