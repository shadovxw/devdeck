import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Checkbox } from "./checkbox";

afterEach(cleanup);

function Demo({ disabled = false }: Readonly<{ disabled?: boolean }>) {
  const [on, setOn] = useState(false);
  return (
    <label>
      <Checkbox checked={on} onCheckedChange={(v) => setOn(v === true)} disabled={disabled} />
      <span>Wrap</span>
    </label>
  );
}

describe("Checkbox", () => {
  it("is named by the label around it, and a click on the label or the box toggles it", () => {
    render(<Demo />);
    const box = screen.getByRole("checkbox", { name: "Wrap" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByText("Wrap"));
    expect(box.getAttribute("aria-checked")).toBe("false");
  });

  it("is a square fill box with no border, and the accent once checked", () => {
    render(<Demo />);
    const box = screen.getByRole("checkbox");
    expect(box.className).toContain("bg-fill");
    expect(box.className).toContain("data-[state=checked]:bg-primary");
    expect(box.className).not.toMatch(/border|rounded|shadow|ring-/);
  });

  it("does not toggle when disabled", () => {
    render(<Demo disabled />);
    const box = screen.getByRole("checkbox");
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect((box as HTMLButtonElement).disabled).toBe(true);
  });
});
