import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { NativeSelect, NativeSelectOption } from "./native-select";

afterEach(cleanup);

function Demo({ disabled = false }: Readonly<{ disabled?: boolean }>) {
  const [value, setValue] = useState("a");
  return (
    <NativeSelect aria-label="Stack" value={value} onChange={(e) => setValue(e.target.value)} disabled={disabled} wrapperClassName="min-w-28">
      <NativeSelectOption value="a">All</NativeSelectOption>
      <NativeSelectOption value="b">Backend</NativeSelectOption>
    </NativeSelect>
  );
}

describe("NativeSelect", () => {
  it("is the real select, found by its name, and changes like one", () => {
    render(<Demo />);
    const select = screen.getByRole("combobox", { name: "Stack" }) as HTMLSelectElement;
    expect(select.tagName).toBe("SELECT");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["All", "Backend"]);
    fireEvent.change(select, { target: { value: "b" } });
    expect(select.value).toBe("b");
  });

  it("is a fill box with no border or rounded corner, the width on the wrapper, and one chevron", () => {
    const { container } = render(<Demo />);
    const select = screen.getByRole("combobox");
    expect(select.className).not.toMatch(/border|rounded|shadow/);
    expect(select.className).toContain("bg-fill");
    expect(select.parentElement!.className).toContain("min-w-28");
    expect(container.querySelectorAll('[data-slot="native-select-icon"]')).toHaveLength(1);
  });

  it("can be disabled", () => {
    render(<Demo disabled />);
    expect((screen.getByRole("combobox") as HTMLSelectElement).disabled).toBe(true);
  });
});
