import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CodeBlock } from "./CodeBlock";
import { Segmented } from "./Segmented";

const wide = (content: number, room: number) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(content);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(room);
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CodeBlock", () => {
  it("shows its label and copies the code, not the label", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<CodeBlock label="Example · workspace.yaml" code="hosts: []" />);
    expect(screen.getByText("Example · workspace.yaml")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy this block" }));
    expect(writeText).toHaveBeenCalledWith("hosts: []");
    await waitFor(() => expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy());
  });

  it("fades, and takes focus to be scrolled, only while there is more to the right", () => {
    wide(900, 400);
    const { container } = render(<CodeBlock code="a very long line" />);
    const pre = container.querySelector("pre")!;
    expect(pre.hasAttribute("data-more")).toBe(true);
    expect(pre.getAttribute("tabindex")).toBe("0");

    pre.scrollLeft = 500; // scrolled to the end
    fireEvent.scroll(pre);
    expect(pre.hasAttribute("data-more")).toBe(false);
    expect(pre.getAttribute("tabindex")).toBeNull();
  });
});

describe("the sliding mark", () => {
  it("sits in the chosen segment only, hidden from screen readers", () => {
    const options = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ];
    const { container } = render(<Segmented label="Pick" options={options} value="b" onChange={() => {}} />);
    const marks = container.querySelectorAll('[data-ui="segment-fill"]');
    expect(marks).toHaveLength(1);
    expect(marks[0].closest("button")?.getAttribute("aria-pressed")).toBe("true");
    expect(marks[0].getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "B" })).toBeTruthy(); // its name is still just its words
  });
});
