import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Textarea } from "./textarea";

afterEach(cleanup);

function Demo() {
  const [v, setV] = useState("a: 1");
  return <Textarea aria-label="Stack file" rows={10} value={v} onChange={(e) => setV(e.target.value)} className="font-mono" />;
}

describe("Textarea", () => {
  it("is the real textarea, and types like one", () => {
    render(<Demo />);
    const box = screen.getByRole("textbox", { name: "Stack file" }) as HTMLTextAreaElement;
    expect(box.tagName).toBe("TEXTAREA");
    expect(box.rows).toBe(10);
    fireEvent.change(box, { target: { value: "b: 2" } });
    expect(box.value).toBe("b: 2");
  });

  it("is a fill box with no border or rounded corner, and keeps the page's classes", () => {
    render(<Demo />);
    const box = screen.getByRole("textbox");
    expect(box.className).toContain("bg-fill");
    expect(box.className).not.toMatch(/border|rounded|shadow|ring-/);
    expect(box.className).toContain("font-mono");
  });
});
