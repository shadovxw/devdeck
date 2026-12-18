import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useUi } from "../../store/ui";
import { useTheme } from "../../theme/store";
import { SettingsPage } from "../SettingsPage";

const rootStyle = (name: string) => document.documentElement.style.getPropertyValue(name);
const frame = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content;

function renderSettings() {
  const router = createMemoryRouter([{ path: "/settings", element: <SettingsPage /> }], { initialEntries: ["/settings"] });
  render(<RouterProvider router={router} />);
  return router;
}

const reset = () => {
  localStorage.clear();
  useTheme.setState({ custom: [], mode: "dark", lightId: "neon-light", darkId: "neon", osDark: false, activeId: "neon", draft: null });
  document.documentElement.removeAttribute("style");
};

beforeEach(reset);
afterEach(() => {
  cleanup();
  reset();
});

describe("Appearance", () => {
  it("lists the sections, with Appearance current and the ones that do not exist yet disabled", () => {
    renderSettings();
    const nav = within(screen.getByRole("navigation", { name: "Settings sections" }));
    expect(nav.getByRole("link", { name: "Appearance" }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("link", { name: "General" }).getAttribute("aria-current")).toBeNull();
    expect(nav.getByText("Keyboard").getAttribute("aria-disabled")).toBe("true");
    expect(nav.getAllByRole("listitem")).toHaveLength(8);
  });

  it("offers Mode, Effects and Reduce motion, and no themes to pick or make", () => {
    renderSettings();
    for (const name of ["Mode", "Effects", "Reduce motion"]) expect(screen.getByRole("radiogroup", { name })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Themes" })).toBeNull();
    expect(screen.queryByText("New theme")).toBeNull();
    expect(screen.queryByText("Import")).toBeNull();
  });
});

describe("Mode", () => {
  it("is Light or Dark, each showing its Default theme", async () => {
    renderSettings();
    const mode = within(screen.getByRole("radiogroup", { name: "Mode" }));
    expect(mode.getAllByRole("radio").map((r) => r.getAttribute("aria-label") ?? r.textContent)).toHaveLength(2);
    expect(mode.getByRole("radio", { name: "Dark" }).getAttribute("aria-checked")).toBe("true");

    fireEvent.click(mode.getByRole("radio", { name: "Light" }));
    await waitFor(() => expect(rootStyle("--bg")).toBe("#f7f7f8"));
    expect(mode.getByRole("radio", { name: "Light" }).getAttribute("aria-checked")).toBe("true");
    expect(frame()).toBe("#f7f7f8");
    expect(document.documentElement.dataset.scheme).toBe("light");
    expect(localStorage.getItem("devdeck.theme.mode")).toBe("light");

    fireEvent.click(mode.getByRole("radio", { name: "Dark" }));
    await waitFor(() => expect(rootStyle("--bg")).toBe("#0b0a0d"));
    expect(frame()).toBe("#0b0a0d");
  });
});

describe("Reduce motion", () => {
  it("turns on and off, marks the page and is remembered", () => {
    renderSettings();
    const row = within(screen.getByRole("radiogroup", { name: "Reduce motion" }));
    expect(row.getByRole("radio", { name: "Off" }).getAttribute("aria-checked")).toBe("true");

    fireEvent.click(row.getByRole("radio", { name: "On" }));
    expect(row.getByRole("radio", { name: "On" }).getAttribute("aria-checked")).toBe("true");
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(localStorage.getItem("devdeck.reduce-motion")).toBe("1");

    fireEvent.click(row.getByRole("radio", { name: "Off" }));
    expect(document.documentElement.dataset.motion).toBeUndefined();
    expect(useUi.getState().reduceMotion).toBe(false);
  });
});
