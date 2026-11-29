import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { routes } from "../app/routes";
import { addSample, dockerBytes, gigabytes, HISTORY_SECONDS, percentOf, type DockerUsage, type MachineUsage } from "../lib/system";

const GB = 1024 ** 3;

const machine: MachineUsage = {
  cpu_percent: 23.4,
  cpu_threads: 16,
  memory: { used: 12 * GB, total: 16 * GB },
  disks: [{ mount: "C:", used: 190 * GB, total: 200 * GB }],
};

const dockerOn: DockerUsage = {
  state: "on",
  vm_bytes: 3 * GB,
  containers: [{ name: "demo-db", cpu: "0.50%", memory: "48.2MiB" }],
  disk: [{ type: "Images", count: "3", size: "1.2GB", reclaimable: "500MB (40%)" }],
};

function renderOverview(docker: DockerUsage, usage: () => Response = () => Response.json(machine)) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const path = url.replace("/api/v1", "");
      if (path === "/system/usage") return Promise.resolve(usage());
      if (path === "/system/docker") return Promise.resolve(Response.json(docker));
      if (path === "/health") return Promise.resolve(Response.json({ status: "ok", version: "test" }));
      return Promise.resolve(Response.json([]));
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/overview"] })} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("sizes", () => {
  it.each([
    [0, "0.0 GB"],
    [1.5 * GB, "1.5 GB"],
    [200 * GB, "200 GB"],
  ])("writes %i bytes as %s", (bytes, want) => {
    expect(gigabytes(bytes)).toBe(want);
  });

  it.each([
    ["512B", 512],
    ["48MiB", 48 * 1024 ** 2],
    ["1.5GiB", 1.5 * GB],
    ["--", 0],
  ])("reads Docker's %s", (text, want) => {
    expect(dockerBytes(text)).toBe(want);
  });

  it("keeps only the readings the graphs show", () => {
    const at = (s: number) => ({ at: s * 1000, cpu: 1, memory: 1 });
    expect(addSample([at(0), at(100)], at(HISTORY_SECONDS + 50)).map((s) => s.at)).toEqual([100_000, (HISTORY_SECONDS + 50) * 1000]);
  });

  it("gives no share of nothing", () => {
    expect(percentOf({ used: 0, total: 0 })).toBe(0);
  });
});

// The graphs' code loads only when the page opens. Loaded here first: in a full run the first load can take
// longer than a test waits for something to show.
beforeAll(() => import("./overview/charts"), 60_000);

describe("Overview, this computer", () => {
  it("shows CPU, memory and each disk, and marks one that is nearly full", async () => {
    renderOverview(dockerOn);
    expect(await screen.findByText("23%")).toBeTruthy();
    expect(screen.getByText("12.0 GB of 16.0 GB RAM")).toBeTruthy();
    expect(screen.getByText("190 GB of 200 GB")).toBeTruthy();
    expect(screen.getByText("10.0 GB free")).toBeTruthy();
    expect((await screen.findByRole("meter", { name: "C:" })).getAttribute("data-tone")).toBe("bad");
    expect(await screen.findByRole("img", { name: "CPU over the last 3 minutes" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Memory over the last 3 minutes" })).toBeTruthy();
  });

  it("shows what Docker takes: in all, by container and on disk", async () => {
    renderOverview(dockerOn);
    expect(within(await screen.findByRole("table", { name: "Memory by container" })).getByText("48.2MiB")).toBeTruthy();
    expect(within(screen.getByRole("table", { name: "Docker disk space" })).getByText("500MB (40%)")).toBeTruthy();
    expect(screen.getByText("3.0 GB")).toBeTruthy();
  });

  it.each([
    ["off", "Docker isn’t running"],
    ["missing", "Docker isn’t installed"],
  ] as const)("says when Docker is %s", async (state, want) => {
    renderOverview({ state, containers: [], disk: [] });
    expect(await screen.findByText(want)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says so when the computer can't be read", async () => {
    renderOverview(dockerOn, () => Response.json({ message: "no" }, { status: 500 }));
    expect((await screen.findByRole("alert")).textContent).toContain("couldn’t be read");
  });
});
