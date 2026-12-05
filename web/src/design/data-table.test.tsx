import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DataTable, RowActions } from "./DataTable";

describe("DataTable", () => {
  it("is a table with an accessible name and the table hook", () => {
    render(
      <DataTable label="Repositories">
        <thead>
          <tr>
            <th>Name</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td data-cell="name">api</td>
          </tr>
        </tbody>
      </DataTable>,
    );
    const table = screen.getByRole("table", { name: "Repositories" });
    expect(table.getAttribute("data-ui")).toBe("table");
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeTruthy();
  });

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
