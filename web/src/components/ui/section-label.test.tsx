import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SectionLabel, columnHead } from "@/components/ui/section-label";

describe("SectionLabel", () => {
  it("is a block with the label hook by default", () => {
    render(<SectionLabel>Agent token</SectionLabel>);
    expect(screen.getByText("Agent token").getAttribute("data-ui")).toBe("section-label");
  });

  it("can be a heading or the label of a field", () => {
    render(
      <>
        <SectionLabel as="h3">Tools</SectionLabel>
        <SectionLabel as="label" htmlFor="t">
          Token
        </SectionLabel>
        <input id="t" />
      </>,
    );
    expect(screen.getByRole("heading", { name: "Tools", level: 3 })).toBeTruthy();
    expect(screen.getByLabelText("Token")).toBeTruthy();
  });

  it("gives a table's column heads the same tracking token", () => {
    expect(columnHead).toContain("tracking-(--track-label)");
  });
});
