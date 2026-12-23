import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Layers } from "lucide-react";

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./empty";
import { EmptyState } from "./empty-state";
import { NoResults } from "./no-results";
import { QuietEmpty } from "./quiet-empty";

afterEach(cleanup);

describe("Empty", () => {
  it("is a plain block with no dashed edge, and its parts carry their slots", () => {
    const { container } = render(
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No stacks</EmptyTitle>
          <EmptyDescription>Add one</EmptyDescription>
        </EmptyHeader>
      </Empty>,
    );
    const empty = container.querySelector('[data-slot="empty"]')!;
    expect(empty.className).not.toMatch(/dashed|rounded|border/);
    expect(screen.getByText("No stacks").getAttribute("data-slot")).toBe("empty-title");
    expect(screen.getByText("Add one").getAttribute("data-slot")).toBe("empty-description");
  });
});

describe("QuietEmpty (kind 2)", () => {
  const renderIt = (props: Parameters<typeof QuietEmpty>[0]) =>
    render(
      <MemoryRouter>
        <QuietEmpty {...props} />
      </MemoryRouter>,
    );

  it("is one quiet line with no orb and no action", () => {
    const { container } = renderIt({ line: "Stack stopped" });
    expect(screen.getByRole("status").textContent).toBe("Stack stopped");
    expect(container.querySelector('[data-ui="quiet-line"]')).not.toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("canvas, [data-ui='mini-orb']")).toBeNull();
  });

  it("offers a link action", () => {
    renderIt({ line: "Nothing", action: { label: "Open stacks", to: "/stacks" } });
    expect(screen.getByRole("link", { name: "Open stacks" }).getAttribute("href")).toBe("/stacks");
  });

  it("offers a button action when it has no link", () => {
    const onClick = vi.fn();
    renderIt({ line: "Nothing", action: { label: "Add", onClick } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("NoResults (kind 3)", () => {
  it("says what was searched for and clears it; no orb", () => {
    const clear = vi.fn();
    const { container } = render(<NoResults query="postgres" onClear={clear} />);
    expect(screen.getByText("0 results for “postgres”")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(clear).toHaveBeenCalledOnce();
    expect(container.querySelector("canvas, [data-ui='mini-orb']")).toBeNull();
  });
});

describe("EmptyState (kind 1)", () => {
  const copy = { headline: "No stacks yet", text: "Why it is empty", kicker: "00 $ Stacks", cta: { label: "New stack" } };
  const renderIt = (props: Partial<Parameters<typeof EmptyState>[0]> = {}) =>
    render(
      <MemoryRouter>
        <EmptyState icon={Layers} empty={copy} {...props} />
      </MemoryRouter>,
    );

  it("is a labelled region with a level 2 heading, and keeps its description for screen readers", () => {
    const { container } = renderIt();
    expect(screen.getByRole("region", { name: "No stacks yet" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "No stacks yet" })).toBeTruthy();
    expect(container.querySelector(".sr-only")!.textContent).toBe("Why it is empty");
  });

  it("disables an action that has no link and no handler, and says when it comes", () => {
    renderIt({ phase: "Phase 4" });
    const button = screen.getByRole("button", { name: /New stack/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toBe("Available in Phase 4");
  });

  it("runs the page's own handler", () => {
    const onCta = vi.fn();
    renderIt({ onCta });
    fireEvent.click(screen.getByRole("button", { name: /New stack/ }));
    expect(onCta).toHaveBeenCalledOnce();
  });

  it("opens the docs link in a new tab, safely", () => {
    renderIt({ empty: { ...copy, secondary: { label: "Read the guide", href: "https://example.com/guide" } } });
    const link = screen.getByRole("link", { name: "Read the guide" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer noopener");
  });
});
