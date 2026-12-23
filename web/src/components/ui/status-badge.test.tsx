import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatusBadge } from "./status-badge";

afterEach(cleanup);

describe("StatusBadge", () => {
  it("does not flash on first render", () => {
    const { container } = render(<StatusBadge state="ok" />);
    expect(screen.getByText("Ready")).toBeTruthy();
    expect(container.querySelector(".flash")).toBeNull();
  });

  it("flashes once when the state changes, and not when it re-renders unchanged", () => {
    const { container, rerender } = render(<StatusBadge state="degraded" />);
    expect(container.querySelector(".flash")).toBeNull();

    rerender(<StatusBadge state="ok" />);
    expect(screen.getByText("Ready")).toBeTruthy();
    expect(container.querySelector(".flash")).not.toBeNull();

    // the same state again keeps the same element (a new key would restart the animation)
    const el = container.querySelector(".flash");
    rerender(<StatusBadge state="ok" title="again" />);
    expect(container.querySelector(".flash")).toBe(el);
  });

  it("never relies on colour alone: every state has a label", () => {
    for (const [state, label] of [
      ["ok", "Ready"],
      ["degraded", "Degraded"],
      ["outdated", "Outdated"],
      ["missing", "Missing"],
    ] as const) {
      const { unmount } = render(<StatusBadge state={state} />);
      expect(screen.getByText(label)).toBeTruthy();
      unmount();
    }
  });
});
