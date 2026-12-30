import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { GraphNode } from "../../lib/project-graph";
import { NodeActions, type Controls } from "./ProjectOverview";

const node = (label: string, services: GraphNode["services"]): GraphNode => ({ id: `repo:${label}`, kind: "repo", label, sub: "", tone: "good", services });

const controls = (over: Partial<Controls> = {}): Controls => ({ running: true, busy: undefined, act: vi.fn(), ...over });

const btn = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

afterEach(cleanup);

describe("a canvas node's buttons", () => {
  it("offers Stop and Restart for what runs, and asks for exactly that node", () => {
    const n = node("demo-api", [{ id: "api", compose: false, state: "ready" }]);
    const c = controls();
    render(<NodeActions node={n} controls={c} />);

    fireEvent.click(btn("Stop demo-api"));
    expect(c.act).toHaveBeenLastCalledWith(n, "stop");
    fireEvent.click(btn("Restart demo-api"));
    expect(c.act).toHaveBeenLastCalledWith(n, "restart");
  });

  it("offers Start once nothing runs", () => {
    const n = node("demo-api", [{ id: "api", compose: false, state: "stopped" }]);
    const c = controls();
    render(<NodeActions node={n} controls={c} />);

    expect(screen.queryByRole("button", { name: "Stop demo-api" })).toBeNull();
    fireEvent.click(btn("Start demo-api"));
    expect(c.act).toHaveBeenCalledWith(n, "start");
  });

  it("has no Restart for a compose file, which can only be stopped and started", () => {
    render(<NodeActions node={node("infra", [{ id: "db", compose: true, state: "ready" }])} controls={controls()} />);
    expect(btn("Stop infra").disabled).toBe(false);
    expect(screen.queryByRole("button", { name: "Restart infra" })).toBeNull();
  });

  it("is disabled until the stack runs, and while the node is busy", () => {
    const n = node("demo-api", [{ id: "api", compose: false, state: "stopped" }]);
    const { rerender } = render(<NodeActions node={n} controls={controls({ running: false })} />);
    expect(btn("Start demo-api").disabled).toBe(true);
    expect(btn("Restart demo-api").title).toBe("Start the project first");

    rerender(<NodeActions node={n} controls={controls({ busy: n.id })} />);
    expect(btn("Start demo-api").disabled).toBe(true);
    expect(btn("Restart demo-api").disabled).toBe(true);
  });

  it("does nothing for a node that runs nothing, and a click doesn't reach the node", () => {
    const { container } = render(<NodeActions node={node("docs", [])} controls={controls()} />);
    expect(container.firstChild).toBeNull();

    const outer = vi.fn();
    render(
      <div onClick={outer}>
        <NodeActions node={node("demo-api", [{ id: "api", compose: false, state: "ready" }])} controls={controls()} />
      </div>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Stop demo-api" })[0]);
    expect(outer).not.toHaveBeenCalled();
  });
});
