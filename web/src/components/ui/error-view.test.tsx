import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ErrorView } from "./error-view";

afterEach(cleanup);

describe("ErrorView on the shadcn alert", () => {
  it("is an alert with a level 2 heading inside a page, and a level 1 one when standalone", () => {
    const { rerender } = render(<ErrorView error={new Error("kaboom")} />);
    expect(screen.getByRole("alert").getAttribute("data-slot")).toBe("alert");
    expect(screen.getByRole("heading", { level: 2, name: "Something went wrong" })).toBeTruthy();
    rerender(<ErrorView standalone error={new Error("kaboom")} />);
    expect(screen.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
  });

  it("keeps its art and logo out of the alert's direct children, which an alert shrinks to 16px", () => {
    render(<ErrorView standalone error="boom" />);
    expect(screen.getByRole("alert").querySelector(":scope > svg")).toBeNull();
  });

  it("offers a reload, a plain link home and the message in the details", () => {
    render(<ErrorView error={new Error("kaboom")} />);
    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to Home" }).getAttribute("href")).toBe("/");
    expect(screen.getByText("kaboom", { exact: false })).toBeTruthy();
  });

  it("says the status of a route error", () => {
    render(<ErrorView error={{ status: 404, statusText: "Not Found", data: "", internal: true }} />);
    expect(screen.getByText("Error 404")).toBeTruthy();
  });
});
