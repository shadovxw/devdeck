import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { routes } from "../app/routes";

beforeAll(() => import("./overview/charts"), 60_000);

type Answers = Partial<Record<"/workspaces" | "/doctor?workspace=demo" | "/git/repos" | "/hosts" | "/features", () => Response>>;

const repo = (over: Record<string, unknown>, work: Record<string, unknown> | null = {}) => ({
  workspace: "demo",
  workspace_name: "Demo",
  repo: "demo-api",
  path: "/code/demo-api",
  remote: "git@example.com:acme/demo-api.git",
  expected: { name: "", email: "" },
  actual: { name: "", email: "" },
  state: "ok",
  ...(work === null ? {} : { work: { branch: "main", detached: false, upstream: "origin/main", ahead: 0, behind: 0, changed: 0, ...work } }),
  ...over,
});

const workspaces = () => Response.json([{ id: "demo", name: "Demo", errors: 0 }]);
const report = (failures: number, warnings: number) => () => Response.json({ workspace: "demo", checks: [], passed: 2, warnings, failures, checked_at: "" });

function renderBoard(answers: Answers) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const path = url.replace("/api/v1", "");
      const answer = answers[path as keyof Answers];
      if (answer) return Promise.resolve(answer());
      if (path === "/system/usage") return Promise.resolve(Response.json({ cpu_percent: 5, cpu_threads: 8, memory: { used: 1, total: 2 }, disks: [] }));
      if (path === "/system/docker") return Promise.resolve(Response.json({ state: "off", containers: [], disk: [] }));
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

describe("Overview, what needs you", () => {
  it("says all clear when every source answered and nothing needs you", async () => {
    renderBoard({ "/workspaces": workspaces, "/doctor?workspace=demo": report(0, 0), "/git/repos": () => Response.json([repo({}), repo({ repo: "demo-web" })]) });
    expect(await screen.findByText(/All clear · 2 repos/)).toBeTruthy();
  });

  it("counts what needs you, each a link to the page that deals with it", async () => {
    renderBoard({
      "/workspaces": workspaces,
      "/doctor?workspace=demo": report(1, 4),
      "/git/repos": () => Response.json([repo({}, { behind: 2, changed: 3 }), repo({ repo: "demo-web", state: "missing" }, null)]),
    });
    const board = within(await screen.findByRole("region", { name: "Needs attention" }));
    expect(board.getByRole("link", { name: /Problems/ }).getAttribute("href")).toBe("/doctor");
    expect(board.getByRole("link", { name: /Behind/ }).getAttribute("href")).toBe("/repos");
    expect(board.getByRole("link", { name: /Uncommitted/ })).toBeTruthy();
    expect(board.getByRole("link", { name: /Not cloned/ })).toBeTruthy();
    expect(screen.queryByText(/All clear/)).toBeNull();
  });

  it("never says all clear when a source could not be read", async () => {
    renderBoard({ "/workspaces": workspaces, "/doctor?workspace=demo": () => Response.json({ message: "no" }, { status: 500 }), "/git/repos": () => Response.json([repo({})]) });
    expect(await screen.findByText(/Couldn’t read health/)).toBeTruthy();
    expect(screen.queryByText(/All clear/)).toBeNull();
  });

  it("shows the features under way with their steps, and the branches the repositories are on", async () => {
    renderBoard({
      "/workspaces": workspaces,
      "/doctor?workspace=demo": report(0, 0),
      "/git/repos": () => Response.json([repo({}, { branch: "feat/demo" }), repo({ repo: "demo-web" }, { branch: "feat/demo" }), repo({ repo: "demo-docs" }, { branch: "main" })]),
      "/features": () =>
        Response.json({
          features: [
            { workspace: "demo", name: "demo-plan", title: "Demo plan", repos: ["demo-api", "demo-web"], steps: 51, steps_done: 19, prs: 0, kind: "feature", branch: "plan/demo-plan", read_only: false, errors: 0, warnings: 0 },
            { workspace: "demo", name: "done", repos: [], steps: 4, steps_done: 4, prs: 0, kind: "task", branch: "plan/done", read_only: false, errors: 0, warnings: 0 },
          ],
          problems: [],
          no_plans_repo: [],
        }),
    });
    expect(await screen.findByText("Demo plan")).toBeTruthy();
    expect(screen.getByText("19/51")).toBeTruthy();
    expect(screen.getByRole("meter", { name: "19 of 51 steps" })).toBeTruthy();
    expect(screen.queryByText("done")).toBeNull();
    expect(await screen.findByText("feat/demo")).toBeTruthy();
    expect(screen.getByText("2 repos")).toBeTruthy();
  });
});
