import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useUi } from "../store/ui";
import { useTheme } from "../theme/store";
import { switchMode } from "./switch-mode";

const from = { x: 10, y: 20 };

beforeEach(() => {
  useTheme.setState({ mode: "dark", lightId: "neon-light", darkId: "neon", osDark: false, activeId: "neon", draft: null });
  useUi.setState({ effects: "full", reduceMotion: false });
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "startViewTransition");
  delete document.documentElement.dataset.themeSwitch;
});

function withTransition() {
  const start = vi.fn((update: () => void) => {
    update();
    return { ready: new Promise<void>(() => {}), finished: Promise.resolve() };
  });
  Object.assign(document, { startViewTransition: start });
  return start;
}

describe("switchMode", () => {
  it("spreads the new look from the button with Effects Full", () => {
    const start = withTransition();
    switchMode("light", from);
    expect(start).toHaveBeenCalledOnce();
    expect(useTheme.getState().mode).toBe("light");
    expect("themeSwitch" in document.documentElement.dataset).toBe(true);
  });

  it.each([
    { name: "Effects Reduced", effects: "reduced", reduce: false },
    { name: "Effects Off", effects: "off", reduce: false },
    { name: "Reduce motion", effects: "full", reduce: true },
  ] as const)("cuts with $name", ({ effects, reduce }) => {
    const start = withTransition();
    useUi.setState({ effects, reduceMotion: reduce });
    switchMode("light", from);
    expect(start).not.toHaveBeenCalled();
    expect(useTheme.getState().mode).toBe("light");
  });

  it("cuts in a browser without view transitions, or without a place to start from", () => {
    switchMode("light", from);
    expect(useTheme.getState().mode).toBe("light");
    const start = withTransition();
    switchMode("dark");
    expect(start).not.toHaveBeenCalled();
    expect(useTheme.getState().mode).toBe("dark");
  });
});
