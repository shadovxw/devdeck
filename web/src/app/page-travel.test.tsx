import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createBrowserRouter, Outlet, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageHeader } from "@/components/ui/page-header";
import { menuNumber } from "../pages/home/launch";
import { useUi } from "../store/ui";
import { TopOrb } from "./TopOrb";
import { useOrbFlight, useTravel } from "./use-travel";

// The orb needs WebGL; here the browser has it, and a stand-in records that the mini orb is asked for.
vi.mock("../design/EmptyOrb", () => ({
  supportsWebGL: () => true,
  MiniOrb: ({ variant }: { variant: string }) => <i data-testid="mini" data-variant={variant} />,
}));

const root = document.documentElement;

afterEach(() => {
  cleanup();
  useUi.setState({ effects: null, introPlaying: false });
  vi.unstubAllGlobals();
});

describe("going back", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));

  it("is marked for a step back through history, and not for a link or a step forward", async () => {
    function Frame() {
      useTravel();
      return <Outlet />;
    }
    const router = createBrowserRouter([{ element: <Frame />, children: [{ path: "*", element: <p>page</p> }] }]);
    render(<RouterProvider router={router} />);
    await act(() => router.navigate("/repos"));
    await act(() => router.navigate("/plugins"));
    expect(root.dataset.travel).toBeUndefined();

    await act(async () => void router.navigate(-1));
    await waitFor(() => expect(root.dataset.travel).toBe("back"));

    await act(async () => void router.navigate(1));
    await waitFor(() => expect(router.state.location.pathname).toBe("/plugins"));
    await waitFor(() => expect(root.dataset.travel).toBeUndefined());
    router.dispose();
  });
});

describe("the orb's flight", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));

  it("is marked only for a change that leaves or reaches Home", async () => {
    function Frame() {
      useOrbFlight(useLocation().pathname === "/");
      return <Outlet />;
    }
    const router = createBrowserRouter([{ element: <Frame />, children: [{ path: "*", element: <p>page</p> }] }]);
    render(<RouterProvider router={router} />);
    const flies = async (path: string) => {
      await act(() => router.navigate(path));
      return "orbFlight" in root.dataset;
    };
    expect("orbFlight" in root.dataset).toBe(false); // arriving is not a change
    expect(await flies("/repos")).toBe(true);
    expect(await flies("/plugins")).toBe(false);
    expect(await flies("/docs")).toBe(false);
    expect(await flies("/")).toBe(true);
    expect(await flies("/hosts")).toBe(true);
    router.dispose();
  });
});

describe("the number in the breadcrumb", () => {
  it.each([
    ["/overview", "00"],
    ["/workspaces", "01"],
    ["/workspaces/acme", "01"],
    ["/connections/github", "06"],
    ["/", undefined],
    ["/nowhere", undefined],
  ])("is the menu's own for %s", (path, number) => {
    expect(menuNumber(path)).toBe(number);
  });

  it("is shown, and left out of what a screen reader says", () => {
    const router = createBrowserRouter([{ path: "*", element: <PageHeader title="Plugins" group="System" /> }]);
    window.history.replaceState(null, "", "/plugins");
    const { container } = render(<RouterProvider router={router} />);
    const index = container.querySelector('[data-ui="crumb-index"]');
    expect(index?.getAttribute("aria-hidden")).toBe("true");
    router.dispose();
  });
});

describe("the top bar's orb", () => {
  const mount = () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(["runs"], []);
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json([]))));
    const router = createBrowserRouter([{ path: "*", element: <TopOrb /> }]);
    return render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  };

  it("is the plain mini orb, hidden from screen readers", () => {
    const { container, getByTestId } = mount();
    expect(getByTestId("mini").dataset.variant).toBe("plain");
    expect(container.querySelector('[data-ui="top-orb"]')?.getAttribute("aria-hidden")).toBe("true");
  });

  it.each([
    ["with Effects off", { effects: "off" as const }],
    ["while the launch intro plays", { introPlaying: true }],
  ])("is not there %s", (_, state) => {
    useUi.setState(state);
    expect(mount().container.innerHTML).toBe("");
  });
});
