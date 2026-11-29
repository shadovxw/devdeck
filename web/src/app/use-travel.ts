import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

/**
 * Marks a page change that leaves or reaches Home (data-orb-flight on <html>): only then does the
 * orb fly (design/pieces.css). The top bar's orb is on every other page, so without this every
 * change between two of them would fly it onto itself, fading a still of it over the live one.
 * Set as the new page is put up, like data-travel below.
 */
export function useOrbFlight(home: boolean): void {
  const { key } = useLocation();
  const was = useRef(home);
  useLayoutEffect(() => {
    const flies = was.current !== home;
    was.current = home;
    if (flies) document.documentElement.dataset.orbFlight = "";
    else delete document.documentElement.dataset.orbFlight;
  }, [key, home]);
}

/**
 * Marks a page change that goes back through history (data-travel="back" on <html>), so it plays
 * in reverse (design/motion.css). It is set as the new page is put up and before it is painted,
 * which is when the transition reads it. Back and forward both come as "POP"; the router's own
 * count of the history entry tells them apart.
 */
export function useTravel(): void {
  const { key } = useLocation();
  const type = useNavigationType();
  const at = useRef<number | null>(null);
  useLayoutEffect(() => {
    const index = (window.history.state as { idx?: number } | null)?.idx ?? null;
    const back = type === "POP" && index !== null && at.current !== null && index < at.current;
    at.current = index;
    if (back) document.documentElement.dataset.travel = "back";
    else delete document.documentElement.dataset.travel;
  }, [key, type]);
}
