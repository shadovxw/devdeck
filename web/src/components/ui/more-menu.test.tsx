import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MoreMenu } from "./more-menu";

afterEach(cleanup);

/** Radix opens a menu on the primary button going down, not on the click. */
const openMenu = (el: HTMLElement) => fireEvent.pointerDown(el, { button: 0, ctrlKey: false });

function setup() {
  const copy = vi.fn();
  const gone = vi.fn();
  const rowClick = vi.fn();
  render(
    <>
      <div onClick={rowClick}>
        <MoreMenu
          label="More actions"
          items={[
            { label: "Copy", onSelect: copy },
            { label: "Disabled", onSelect: gone, disabled: true },
            { label: "Delete", onSelect: gone, destructive: true },
          ]}
        />
      </div>
      <p>outside</p>
    </>,
  );
  return { copy, gone, rowClick };
}

describe("the menu behind a more button", () => {
  it("opens, runs a choice and closes", async () => {
    const { copy } = setup();
    const button = screen.getByRole("button", { name: "More actions" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    openMenu(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Copy" }));
    expect(copy).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("does not run a disabled choice", async () => {
    const { gone } = setup();
    openMenu(screen.getByRole("button", { name: "More actions" }));
    const item = await screen.findByRole("menuitem", { name: "Disabled" });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(item);
    expect(gone).not.toHaveBeenCalled();
  });

  it("marks the risky choice", async () => {
    setup();
    openMenu(screen.getByRole("button", { name: "More actions" }));
    expect((await screen.findByRole("menuitem", { name: "Delete" })).getAttribute("data-variant")).toBe("destructive");
    expect(screen.getByRole("menuitem", { name: "Copy" }).getAttribute("data-variant")).toBe("default");
  });

  it("closes with Escape", async () => {
    setup();
    openMenu(screen.getByRole("button", { name: "More actions" }));
    const menu = await screen.findByRole("menu");
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("opens from the keyboard and moves between the choices, skipping the disabled one", async () => {
    setup();
    const button = screen.getByRole("button", { name: "More actions" });
    button.focus();
    fireEvent.keyDown(button, { key: "Enter" });
    await screen.findByRole("menu");
    const copy = screen.getByRole("menuitem", { name: "Copy" });
    await waitFor(() => expect(document.activeElement).toBe(copy));
    fireEvent.keyDown(copy, { key: "ArrowDown" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Delete" })));
  });

  it("keeps clicks away from what the button sits in, such as a table row", async () => {
    const { rowClick } = setup();
    const button = screen.getByRole("button", { name: "More actions" });
    fireEvent.click(button);
    openMenu(button);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Copy" }));
    expect(rowClick).not.toHaveBeenCalled();
  });
});
