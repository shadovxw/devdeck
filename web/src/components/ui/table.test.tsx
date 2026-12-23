import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RowActions, Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./table";

afterEach(cleanup);

describe("Table", () => {
  it("is a table with an accessible name and the table hook, inside a scrolling wrapper", () => {
    const { container } = render(
      <Table aria-label="Repositories">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell data-cell="name">api</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const table = screen.getByRole("table", { name: "Repositories" });
    expect(table.getAttribute("data-ui")).toBe("table");
    expect(table.parentElement!.getAttribute("data-ui")).toBe("table-wrap");
    expect(container.querySelector(".overflow-x-auto")).toBe(table.parentElement);
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "api" }).getAttribute("data-cell")).toBe("name");
  });

  it("puts no look of its own on the parts: the stylesheet draws the table", () => {
    render(
      <Table aria-label="Parts">
        <TableCaption>Caption</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>H</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow data-muted>
            <TableCell>C</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>F</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );
    for (const part of [screen.getByRole("columnheader"), screen.getAllByRole("cell")[0], screen.getAllByRole("rowgroup")[0]]) {
      expect(part.className).not.toMatch(/border|rounded|h-10|p-2|px-2/);
    }
    expect(screen.getAllByRole("row")[1].hasAttribute("data-muted")).toBe(true);
  });
});

describe("RowActions", () => {
  it("keeps a row's buttons in the page and in the tab order", () => {
    render(
      <RowActions>
        <button type="button">Fetch</button>
      </RowActions>,
    );
    const button = screen.getByRole("button", { name: "Fetch" });
    expect(button.closest('[data-ui="row-actions"]')).toBeTruthy();
    expect(button.tabIndex).toBe(0);
  });
});

describe("Table, spaced variant", () => {
  it("is a table of its own look: no stylesheet hook, rows apart, and the page's classes on top", () => {
    render(
      <Table variant="spaced" aria-label="Grid" className="min-w-[720px]">
        <TableBody>
          <TableRow className="bg-bg">
            <TableCell>x</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const table = screen.getByRole("table", { name: "Grid" });
    expect(table.getAttribute("data-ui")).toBe("table-spaced");
    expect(table.className).toContain("border-separate");
    expect(table.className).not.toContain("border-collapse");
    expect(table.className).toContain("min-w-[720px]");
    expect(screen.getByRole("row").className).toContain("bg-bg");
  });
});
