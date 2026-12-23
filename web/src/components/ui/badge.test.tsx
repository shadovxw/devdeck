import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Badge } from "./badge";

afterEach(cleanup);

describe("Badge", () => {
  it("says its word and carries its tone", () => {
    render(<Badge tone="warning">WARN</Badge>);
    const badge = screen.getByText("WARN");
    expect(badge.getAttribute("data-slot")).toBe("badge");
    expect(badge.getAttribute("data-tone")).toBe("warning");
    expect(badge.getAttribute("data-variant")).toBe("tone");
  });

  it("has no tone unless it is given one", () => {
    render(<Badge variant="secondary">New</Badge>);
    const badge = screen.getByText("New");
    expect(badge.hasAttribute("data-tone")).toBe(false);
    expect(badge.getAttribute("data-variant")).toBe("secondary");
  });
});
