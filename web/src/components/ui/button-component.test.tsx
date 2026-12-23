import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Button } from "./button";

afterEach(cleanup);

describe("Button", () => {
  it("is a type=button unless it says otherwise, so it never submits a form by accident", () => {
    render(
      <form>
        <Button>Plain</Button>
        <Button type="submit">Save</Button>
      </form>,
    );
    expect(screen.getByRole("button", { name: "Plain" }).getAttribute("type")).toBe("button");
    expect(screen.getByRole("button", { name: "Save" }).getAttribute("type")).toBe("submit");
  });

  it("puts no type on a link it renders through asChild", () => {
    render(
      <Button asChild>
        <a href="https://example.com">Docs</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Docs" }).hasAttribute("type")).toBe(false);
  });

  it("gives the plain variant only the caller's classes", () => {
    render(
      <Button variant="plain" className="text-start">
        Row
      </Button>,
    );
    const row = screen.getByRole("button", { name: "Row" });
    expect(row.className).toBe("text-start");
    expect(row.getAttribute("data-variant")).toBe("plain");
  });

  it("keeps the button look for the named variants", () => {
    render(<Button variant="destructive" size="sm">Remove</Button>);
    expect(screen.getByRole("button", { name: "Remove" }).className).toBe("btn btn-ghost btn-danger btn-sm");
  });
});
