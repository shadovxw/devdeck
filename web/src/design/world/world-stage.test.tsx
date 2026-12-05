import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { keys } from "../../lib/queries";
import type { WorldColors, WorldView } from "./scene";

// The scene needs WebGL; a stand-in records what WorldStage asks of it.
const calls = vi.hoisted(() => ({
  created: 0,
  draws: [] as WorldView[],
  colors: [] as WorldColors[],
  disposed: 0,
  broken: false,
}));

vi.mock("./scene", () => ({
  createWorld: (_canvas: HTMLCanvasElement, colors: WorldColors) => {
    if (calls.broken) throw new Error("no context");
    calls.created++;
    calls.colors.push(colors);
    return {
      draw: (view: WorldView) => calls.draws.push(view),
      setColors: (c: WorldColors) => calls.colors.push(c),
      setCount: () => {},
      resize: () => {},
      dispose: () => {
        calls.disposed++;
      },
    };
  },
}));

const { default: WorldStage } = await import("./WorldStage");

const root = document.documentElement;
const pause = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));

function mount(path: string, still = false) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(keys.runs, []);
  const router = createMemoryRouter([{ path: "*", element: <WorldStage still={still} /> }], { initialEntries: [path] });
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router };
}

beforeEach(() => {
  Object.assign(calls, { created: 0, disposed: 0, broken: false });
  calls.draws.length = 0;
  calls.colors.length = 0;
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json([]))));
  // Frames stamped by the same clock as performance.now(), as a browser stamps them. In a long
  // test run jsdom's own stamps start from a different zero, and the loop would draw nothing.
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 16));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
  root.style.setProperty("--primary", "#3d8bff");
});
afterEach(() => {
  cleanup();
  root.removeAttribute("style");
  vi.unstubAllGlobals();
});

describe("WorldStage", () => {
  it("flags the page while it is there, and lets go of everything when it leaves", () => {
    const { unmount } = mount("/repos");
    expect(root.dataset.world).toBe("");
    expect(calls.created).toBe(1);
    unmount();
    expect(root.dataset.world).toBeUndefined();
    expect(calls.disposed).toBe(1);
  });

  it("keeps drawing on a page, with the camera on its way to that page's place", async () => {
    mount("/repos");
    await waitFor(() => expect(calls.draws.length).toBeGreaterThan(2));
    expect(calls.draws.at(-1)?.camera).toMatchObject({ depth: 1 });
  });

  it("on Home draws once, to be ready, and then rests until another page", async () => {
    const { router } = mount("/");
    expect(calls.draws).toHaveLength(0);
    await pause(350);
    expect(calls.draws).toHaveLength(1);
    await pause(200);
    expect(calls.draws).toHaveLength(1);
    await act(() => router.navigate("/repos"));
    await waitFor(() => expect(calls.draws.length).toBeGreaterThan(3));
    expect(calls.created).toBe(1); // the same world: a page change never rebuilds it
  });

  it("when still, draws one frame from the middle and no light", async () => {
    const { container } = mount("/repos", true);
    await pause(200);
    expect(calls.draws).toHaveLength(1);
    expect(calls.draws[0].camera).toEqual({ x: 0, y: 0, turn: 0, depth: 0 });
    expect(container.querySelector('[data-ui="world-light"]')).toBeNull();
  });

  it("stops while the window is not the one in use", async () => {
    mount("/repos");
    await waitFor(() => expect(calls.draws.length).toBeGreaterThan(2));
    act(() => void window.dispatchEvent(new Event("blur")));
    const at = calls.draws.length;
    await pause(150);
    expect(calls.draws).toHaveLength(at);
    act(() => void window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(calls.draws.length).toBeGreaterThan(at));
  });

  it("takes the theme's new accent", async () => {
    mount("/repos");
    root.style.setProperty("--primary", "#c27aff");
    await waitFor(() => expect(calls.colors.at(-1)?.accent).toBe("#c27aff"));
  });

  it("keeps the grid and the light when no drawing context can be had", () => {
    calls.broken = true;
    const { container } = mount("/repos");
    expect(container.querySelector('[data-ui="world-grid"]')).not.toBeNull();
    expect(container.querySelector('[data-ui="world-light"]')).not.toBeNull();
  });
});
