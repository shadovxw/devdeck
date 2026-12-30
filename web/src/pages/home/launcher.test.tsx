import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routes } from "../../app/routes";
import type { RunStatus, WorkspaceSummary } from "../../lib/types";
import { PAUSED_TITLE, useServerLink } from "../../lib/server-link";
import { useUi } from "../../store/ui";
import { greeting } from "./Launcher";

vi.mock("../../design/orb/OrbCanvas", () => ({ default: () => <canvas data-testid="orb-canvas" /> }));

const acme = { id: "acme", name: "Acme shop", errors: 0 } as WorkspaceSummary;
const running: RunStatus = {
  workspace: "acme",
  stack: "web",
  state: "running",
  started_at: new Date().toISOString(),
  services: [{ id: "api", kind: "command", state: "ready", restarts: 0 }],
};

function mockServer({ workspaces = [acme], runs = [] as RunStatus[] } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const path = url.replace("/api/v1", "").split("?")[0];
      const json = (v: unknown) => Promise.resolve(Response.json(v));
      if (path === "/health") return json({ status: "ok", version: "test" });
      if (path === "/workspaces") return json(workspaces);
      if (path === "/runs") return json(runs);
      if (path.startsWith("/system/")) return Promise.resolve(Response.json({ message: "not read here" }, { status: 404 }));
      if (path === "/ui/state") return Promise.resolve(new Response(null, { status: 204 }));
      return json([]);
    }),
  );
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  useUi.setState({ effects: null, name: "", sidebarOpen: false, closedGroups: [] });
  vi.unstubAllGlobals();
  useServerLink.getState().reset();
});

/** The server went away 5s ago, after the app was up. */
const serverGone = () => act(() => useServerLink.setState({ everUp: true, failures: 2, downSince: Date.now() - 5_000, lastFailAt: Date.now() }));

describe("greeting", () => {
  it.each([
    [3, "Good evening"],
    [5, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [17, "Good afternoon"],
    [18, "Good evening"],
    [23, "Good evening"],
  ])("at %i:00 says %s", (hour, want) => {
    expect(greeting(new Date(2026, 10, 22, hour))).toBe(want);
  });
});

describe("Neon Home, the launcher", () => {
  it("greets you by name, says the workspace, and shows the orb's state", async () => {
    mockServer();
    useUi.setState({ name: "Sam" });
    renderAt("/");
    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(h1.textContent).toMatch(/^Good (morning|afternoon|evening), Sam\.$/);
    expect(await screen.findByText(/Project · Acme shop ·/)).toBeTruthy();
    expect(await screen.findByText("Idle · Ready")).toBeTruthy();
  });

  it("greets without a name when none is set", async () => {
    mockServer();
    renderAt("/");
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toMatch(/^Good (morning|afternoon|evening)\.$/);
  });

  it("looks the same with stacks running; the orb's line leads to Overview", async () => {
    mockServer({ runs: [running] });
    renderAt("/");
    const line = await screen.findByRole("link", { name: "Idle · 1 project running" });
    expect(line.getAttribute("href")).toBe("/overview");
    expect(screen.queryByText("web")).toBeNull(); // Home shows nothing about the stack itself
    expect(screen.getByRole("navigation", { name: "Launch" })).toBeTruthy();
  });

  it("with no workspace yet, the orb's line leads to Workspaces and its hero", async () => {
    mockServer({ workspaces: [] });
    renderAt("/");
    const line = await screen.findByRole("link", { name: "Idle · Set up a project" });
    expect(line.getAttribute("href")).toBe("/workspaces");
    expect(line.getAttribute("title")).toBe("Set up a project");
    fireEvent.click(line);
    expect(await screen.findByRole("region", { name: "No projects yet" })).toBeTruthy();
  });

  it("has no sidebar: every page is in a numbered list, by group, with what it is for", async () => {
    mockServer();
    renderAt("/");
    const menu = within(await screen.findByRole("navigation", { name: "Launch" }));
    expect(menu.getByRole("link", { name: /^Remote hosts/ }).getAttribute("href")).toBe("/hosts");
    expect(menu.queryByRole("link", { name: /^(Run modes|Logs|Images)/ })).toBeNull(); // tabs inside a project
    expect(menu.getByRole("link", { name: /Overview/ }).textContent).toContain("this computer at a glance");
    expect(menu.queryByRole("link", { name: /^Home/ })).toBeNull();
    expect(menu.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["// Workyour code", "// Runwhat's running", "// Systemsetup"]);
    expect(document.documentElement.dataset.homeBare).toBe("");
    expect(document.querySelector('[data-ui="topbar"]')).toBeNull();
  });

  const selected = () => document.querySelector('[data-ui="menu-item"][data-active] [data-ui="menu-name"]')?.textContent;
  const press = (key: string, more: Record<string, unknown> = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...more });

  it("one page is always selected: the arrows move it round the list and the numbers pick it", async () => {
    mockServer();
    renderAt("/");
    await screen.findByRole("navigation", { name: "Launch" });
    expect(selected()).toBe("Overview");
    press("ArrowDown");
    expect(selected()).toBe("Projects");
    expect(document.activeElement?.textContent).toContain("Projects"); // Enter is then the link's own
    press("ArrowUp");
    press("ArrowUp");
    expect(selected()).toBe("Settings"); // round from the top
    press("4");
    expect(selected()).toBe("Remote hosts");
    press("5", { ctrlKey: true }); // a browser shortcut, not ours
    expect(selected()).toBe("Remote hosts");
  });

  it("selects the page under the pointer, and keeps it when the pointer leaves", async () => {
    mockServer();
    renderAt("/");
    const menu = await screen.findByRole("navigation", { name: "Launch" });
    fireEvent.pointerEnter(within(menu).getByRole("link", { name: /Repositories/ }).closest("li") as HTMLElement);
    expect(selected()).toBe("Repositories");
    expect(menu.dataset.engaged).toBe("true");
    fireEvent.pointerLeave(menu);
    expect(menu.dataset.engaged).toBeUndefined();
    expect(selected()).toBe("Repositories");
  });

  it("offers a page's sub-pages, and shows its shortcut", async () => {
    mockServer();
    renderAt("/");
    const menu = within(await screen.findByRole("navigation", { name: "Launch" }));
    const row = (name: RegExp) => within(menu.getByRole("link", { name }).closest("li") as HTMLElement);
    expect(row(/^Connections/).getByRole("link", { name: "Claude access" }).getAttribute("href")).toBe("/claude");
    expect(menu.queryByRole("link", { name: "Resources" })).toBeNull();
    expect(menu.getByRole("link", { name: /^Repositories/ }).getAttribute("aria-keyshortcuts")).toBe("G R");
  });

  it("leaves the arrows and numbers to the page search while it is open", async () => {
    mockServer();
    renderAt("/");
    await screen.findByRole("navigation", { name: "Launch" });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const box = await screen.findByRole("combobox", { name: "Where to?" });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "4" });
    expect(selected()).toBe("Overview");
  });

  it("picking a page names it for the flight into the sidebar, and the sidebar comes back", async () => {
    mockServer();
    renderAt("/");
    const repos = within(await screen.findByRole("navigation", { name: "Launch" })).getByRole("link", { name: /Repositories/ });
    fireEvent.click(repos);
    expect(document.documentElement.dataset.launch).toBe("");
    expect(await screen.findByRole("heading", { level: 1, name: "Repositories" })).toBeTruthy();
    expect(document.documentElement.dataset.homeBare).toBeUndefined();
  });

  it("finds a page by name and opens it with Enter; arrows move, Escape clears", async () => {
    mockServer();
    const router = renderAt("/");
    // Ctrl K opens the page search on Home.
    expect(await screen.findByRole("button", { name: "Ctrl K" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Where to?" })).toBeNull();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const box = await screen.findByRole("combobox", { name: "Where to?" });
    expect(box.getAttribute("aria-expanded")).toBe("false");

    fireEvent.change(box, { target: { value: "work" } });
    const list = within(screen.getByRole("listbox", { name: "Pages" }));
    const options = list.getAllByRole("option");
    expect(options[0].textContent).toContain("Projects");
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    expect(box.getAttribute("aria-activedescendant")).toBe(options[0].id);

    fireEvent.keyDown(box, { key: "Escape" });
    expect((box as HTMLInputElement).value).toBe("");

    fireEvent.change(box, { target: { value: "repo" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByRole("heading", { level: 1, name: "Repositories" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/repos");
  });
});

describe("when the server goes away while in use", () => {
  it("the orb turns to its warning state and thinks; the strip says actions wait", async () => {
    mockServer();
    renderAt("/");
    await screen.findByText("Idle · Ready");
    serverGone();
    expect(await screen.findByText("Thinking · Reconnecting")).toBeTruthy();
    expect(await screen.findByText(/Reconnecting · [56]s/)).toBeTruthy();
    expect(screen.getByText("Actions paused")).toBeTruthy();
  });

  it("buttons that change things are disabled and say why", async () => {
    mockServer({ runs: [running] });
    renderAt("/overview");
    const stopAll = await screen.findByRole("button", { name: /Stop all/ });
    expect((stopAll as HTMLButtonElement).disabled).toBe(false);
    serverGone();
    expect((stopAll as HTMLButtonElement).disabled).toBe(true);
    expect(stopAll.getAttribute("title")).toBe(PAUSED_TITLE);
  });
});

describe("empty pages: the mini-orb pattern", () => {
  it("Workspaces with none yet: one mono line, one headline, one action, one command", async () => {
    mockServer({ workspaces: [] });
    renderAt("/workspaces");
    const empty = within(await screen.findByRole("region", { name: "No projects yet" }));
    expect(empty.getByText("00 $ Projects · none yet")).toBeTruthy();
    expect(empty.getByRole("heading", { level: 2 }).textContent).toBe("No projects yet");
    expect(empty.getByText("$ devdeck workspace check <folder>")).toBeTruthy();
    expect(empty.getByRole("link", { name: /setup guide/i })).toBeTruthy();
    fireEvent.click(empty.getByRole("button", { name: /New project/ }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

});

describe("Settings → General", () => {
  it("keeps your name for the greeting", async () => {
    mockServer();
    renderAt("/settings#general");
    fireEvent.click(await screen.findByRole("link", { name: "General" }));
    const field = await screen.findByRole("textbox", { name: "Your name" });
    fireEvent.change(field, { target: { value: "Sam" } });
    expect(useUi.getState().name).toBe("Sam");
    expect(localStorage.getItem("devdeck.name")).toBe("Sam");
  });
});
