import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Tabs, TabsList, TabsTrigger } from "./tabs";

afterEach(cleanup);

/** Radix opens a tab on the primary mouse button going down, not on the click. */
const press = (el: HTMLElement) => fireEvent.mouseDown(el, { button: 0 });

function Demo() {
  const [value, setValue] = useState("all");
  return (
    <Tabs value={value} onValueChange={setValue}>
      <TabsList aria-label="Levels">
        <TabsTrigger value="all">All</TabsTrigger>
        <TabsTrigger value="errors">
          Errors <span>7</span>
        </TabsTrigger>
        <TabsTrigger value="warnings">Warnings</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

describe("Tabs", () => {
  it("marks the open tab and puts only it in the tab order", () => {
    render(<Demo />);
    expect(screen.getByRole("tab", { name: "All" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: /Errors/ }).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("tab", { name: /Errors/ }).tabIndex).toBe(-1);
    expect(screen.getByRole("tablist", { name: "Levels" })).toBeTruthy();
  });

  it("draws the accent line only under the open tab", () => {
    render(<Demo />);
    const marks = () => document.querySelectorAll('[data-ui="tab-mark"]');
    expect(marks().length).toBe(1);
    expect(screen.getByRole("tab", { name: "All" }).querySelector('[data-ui="tab-mark"]')).toBeTruthy();
    press(screen.getByRole("tab", { name: /Errors/ }));
    expect(screen.getByRole("tab", { name: /Errors/ }).querySelector('[data-ui="tab-mark"]')).toBeTruthy();
    expect(marks().length).toBe(1);
  });

  it("selects on press and shows the count in the label", () => {
    render(<Demo />);
    const errors = () => screen.getByRole("tab", { name: /^Errors\s?7$/ });
    press(errors());
    expect(errors().getAttribute("aria-selected")).toBe("true");
  });

  it("moves with the arrow keys, wrapping at the ends, and with Home and End", async () => {
    render(<Demo />);
    const tabs = () => screen.getAllByRole("tab");
    // Radix moves focus on a timer, and a tab opens when it takes focus.
    const key = async (from: number, k: string, to: number) => {
      fireEvent.keyDown(tabs()[from], { key: k });
      await waitFor(() => expect(tabs()[to].getAttribute("aria-selected")).toBe("true"));
    };
    tabs()[0].focus();
    await key(0, "ArrowLeft", 2);
    await key(2, "ArrowRight", 0);
    await key(0, "End", 2);
    await key(2, "Home", 0);
  });

  it("does not select a disabled tab", () => {
    render(
      <Tabs value="a" onValueChange={() => {}}>
        <TabsList aria-label="Pages">
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b" disabled>
            B
          </TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    press(screen.getByRole("tab", { name: "B" }));
    expect(screen.getByRole("tab", { name: "B" }).getAttribute("aria-selected")).toBe("false");
  });
});
