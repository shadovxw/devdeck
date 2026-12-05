import { QueryClient, QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { motionLevel } from "../../lib/motion";
import { keys } from "../../lib/queries";
import { useMotionLevel } from "../../lib/use-motion-level";
import type { RunStatus, ServiceState } from "../../lib/types";
import { useUi } from "../../store/ui";
import { useBusy, useErrors } from "./signals";
import { World } from "./World";

const run = (state: RunStatus["state"], service: ServiceState = "ready"): RunStatus => ({
  workspace: "acme",
  stack: "full",
  state,
  started_at: "2026-11-29T10:00:00Z",
  services: [{ id: "demo-api", kind: "node", state: service, restarts: 0 }],
});

let client: QueryClient;
const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  client.setQueryData(keys.runs, [run("running")]);
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json([]))));
});
afterEach(() => {
  cleanup();
  useUi.setState({ effects: null, reduceMotion: false, introPlaying: false });
  vi.unstubAllGlobals();
});

describe("the motion level", () => {
  it.each([
    ["full", false, "full"],
    ["reduced", false, "reduced"],
    ["off", false, "off"],
    ["full", true, "off"],
    ["reduced", true, "off"],
  ] as const)("with Effects %s and reduced motion %s is %s", (effects, reduced, level) => {
    expect(motionLevel(effects, reduced)).toBe(level);
  });

  it("follows the settings as they change", () => {
    const { result } = renderHook(() => useMotionLevel());
    expect(result.current).toBe("full");
    act(() => useUi.setState({ effects: "reduced" }));
    expect(result.current).toBe("reduced");
    act(() => useUi.setState({ reduceMotion: true }));
    expect(result.current).toBe("off");
  });
});

describe("World", () => {
  it("is not there without WebGL, so nothing of it loads or runs", () => {
    const { container } = render(<World />, { wrapper });
    expect(container.innerHTML).toBe("");
  });
});

describe("what the world reacts to", () => {
  it("is busy while a write is under way, and at rest after", async () => {
    let finish = () => {};
    const { result } = renderHook(() => ({ busy: useBusy("/repos"), write: useMutation({ mutationFn: () => new Promise<void>((done) => (finish = done)) }) }), { wrapper });
    expect(result.current.busy).toBe(false);
    act(() => result.current.write.mutate());
    await waitFor(() => expect(result.current.busy).toBe(true));
    act(() => finish());
    await waitFor(() => expect(result.current.busy).toBe(false));
  });

  it("is busy while a stack starts", async () => {
    const { result } = renderHook(() => useBusy("/"), { wrapper });
    act(() => void client.setQueryData(keys.runs, [run("starting")]));
    await waitFor(() => expect(result.current).toBe(true));
  });

  it.each([
    ["/doctor", true],
    ["/repos", false],
  ])("counts a Doctor check as work only on Health (%s: %s)", async (path, busy) => {
    const { result } = renderHook(
      () => {
        useQuery({ queryKey: ["doctor", "acme", ""], queryFn: () => new Promise<never>(() => {}) });
        return useBusy(path);
      },
      { wrapper },
    );
    await waitFor(() => expect(client.isFetching({ queryKey: ["doctor"] })).toBe(1));
    expect(result.current).toBe(busy);
  });

  it("reports a failed write once, and not a failed read", async () => {
    const onError = vi.fn();
    const { result } = renderHook(
      () => {
        useErrors(onError);
        const read = useQuery({ queryKey: ["broken"], queryFn: () => Promise.reject(new Error("away")) });
        return { read, write: useMutation({ mutationFn: () => Promise.reject(new Error("refused")) }) };
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.read.isError).toBe(true));
    expect(onError).not.toHaveBeenCalled();
    act(() => result.current.write.mutate());
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  });

  it("reports a service that starts failing, but not one that already was", async () => {
    client.setQueryData(keys.runs, [run("degraded", "failed")]);
    const onError = vi.fn();
    renderHook(() => useErrors(onError), { wrapper });
    expect(onError).not.toHaveBeenCalled();
    act(() => void client.setQueryData(keys.runs, [run("running")]));
    await waitFor(() => expect(client.getQueryData<RunStatus[]>(keys.runs)?.[0].state).toBe("running"));
    act(() => void client.setQueryData(keys.runs, [run("degraded", "restarting")]));
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  });
});
