import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TryDemo } from "./TryDemo";

const run = { workspace: "devdeck-demo", stack: "dev", state: "starting", started_at: "", services: [] };

function show(start: () => Response, create = () => Response.json({ id: "devdeck-demo" })) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      return Promise.resolve(url.endsWith("/workspaces/demo") ? create() : start());
    }),
  );
  const onReady = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TryDemo onReady={onReady} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Try the demo" }));
  return { calls, onReady };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Try the demo", () => {
  it("makes the project, starts it and opens it", async () => {
    const success = vi.spyOn(toast, "success");
    const { calls, onReady } = show(() => Response.json(run, { status: 202 }));
    await waitFor(() => expect(onReady).toHaveBeenCalledWith("devdeck-demo"));
    expect(calls).toEqual(["POST /api/v1/workspaces/demo", "POST /api/v1/workspaces/devdeck-demo/stacks/dev/start"]);
    expect(success).toHaveBeenCalledWith("The demo is running", expect.anything());
  });

  it.each([
    ["it runs already", 409, "that run mode is already running", 0],
    ["a port is taken", 422, "this machine isn't ready", 1],
  ])("opens the project too when %s", async (_, status, message, toasts) => {
    const error = vi.spyOn(toast, "error");
    const { onReady } = show(() => Response.json({ message }, { status }));
    await waitFor(() => expect(onReady).toHaveBeenCalledWith("devdeck-demo"));
    expect(error).toHaveBeenCalledTimes(toasts);
  });

  it("says so when it can't be made, and opens nothing", async () => {
    const error = vi.spyOn(toast, "error");
    const { onReady } = show(() => Response.json(run), () => Response.json({ message: "the demo couldn't be created" }, { status: 500 }));
    await waitFor(() => expect(error).toHaveBeenCalledWith("the demo couldn't be created", expect.anything()));
    expect(onReady).not.toHaveBeenCalled();
  });
});
