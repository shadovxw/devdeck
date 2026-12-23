import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CardFan, cardWidthFor, GAP, MAX_CARD, MIN_CARD, poseFor, rowSizeFor, SCALE, STRIP_BELOW } from "./CardFan";

const five = ["alpha", "beta", "gamma", "delta", "epsilon"];

function fan(items = five) {
  const onOpen = vi.fn();
  render(
    <CardFan
      items={items}
      keyOf={(s) => s}
      label="Things"
      motion="still"
      onOpen={onOpen}
      renderItem={(s) => (
        <button type="button" aria-label={`Card ${s}`}>
          {s}
        </button>
      )}
    />,
  );
  return { onOpen, region: screen.getByRole("region", { name: "Things" }) };
}

const cardOf = (name: string) => screen.getByRole("button", { name: `Card ${name}` }).closest("[data-ui=fan-card]") as HTMLElement;
const expanded = () => [...document.querySelectorAll("[data-ui=fan-card][data-expanded]")].map((li) => li.textContent);
const mouse = { pointerType: "mouse", buttons: 0 };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.input;
});

describe("CardFan", () => {
  it("tiles the cards in order, and a click on any of them opens it", () => {
    const { onOpen, region } = fan();
    expect(region.dataset.layout).toBe("tiles");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(five);
    fireEvent.click(screen.getByRole("button", { name: "Card delta" }));
    expect(onOpen).toHaveBeenCalledWith("delta");
  });

  it("gives every card the same size and a gap beside it, so none overlaps", () => {
    const { region } = fan();
    const lis = [...region.querySelectorAll<HTMLElement>("[data-ui=fan-card]")];
    expect(new Set(lis.map((li) => li.style.width)).size).toBe(1);
    const row = lis[0].parentElement as HTMLElement;
    expect(parseFloat(row.style.gap)).toBeCloseTo(parseFloat(lis[0].style.width) * GAP);
  });

  it("opens up the card under a mouse, above the rest, and closes it when the mouse leaves", () => {
    fan();
    const at = five.map((n) => cardOf(n).style.width);
    fireEvent.pointerEnter(cardOf("gamma"), mouse);
    expect(expanded()).toEqual(["gamma"]);
    expect(Number(cardOf("gamma").style.zIndex)).toBeGreaterThan(Number(cardOf("beta").style.zIndex));
    // The places never move.
    expect(five.map((n) => cardOf(n).style.width)).toEqual(at);
    fireEvent.pointerLeave(cardOf("gamma"), mouse);
    expect(expanded()).toEqual([]);
  });

  it("goes from one card to the next as one change", () => {
    fan();
    fireEvent.pointerEnter(cardOf("beta"), mouse);
    fireEvent.pointerEnter(cardOf("gamma"), mouse);
    expect(expanded()).toEqual(["gamma"]);
    // A leave that arrives late, for a card already left, closes nothing.
    fireEvent.pointerLeave(cardOf("beta"), mouse);
    expect(expanded()).toEqual(["gamma"]);
  });

  it.each([
    { name: "a finger", pointer: { pointerType: "touch", buttons: 0 } },
    { name: "a held button", pointer: { pointerType: "mouse", buttons: 1 } },
  ])("doesn't open up for $name", ({ pointer }) => {
    fan();
    fireEvent.pointerEnter(cardOf("alpha"), pointer);
    fireEvent.pointerMove(cardOf("alpha"), pointer);
    expect(expanded()).toEqual([]);
  });

  it("opens up for the keyboard's focus, and not for the focus a click leaves", () => {
    fan();
    document.documentElement.dataset.input = "keyboard";
    act(() => screen.getByRole("button", { name: "Card beta" }).focus());
    expect(expanded()).toEqual(["beta"]);
    act(() => screen.getByRole("button", { name: "Card gamma" }).focus());
    expect(expanded()).toEqual(["gamma"]);
    act(() => (document.activeElement as HTMLElement).blur());
    expect(expanded()).toEqual([]);

    document.documentElement.dataset.input = "pointer";
    act(() => screen.getByRole("button", { name: "Card alpha" }).focus());
    expect(expanded()).toEqual([]);
  });

  it("starts another row when one is full (five at the 1024 px a test page is laid out for)", () => {
    const { region } = fan([...five, "zeta", "eta", "theta"]);
    expect([...region.querySelectorAll("ul")].map((ul) => ul.children.length)).toEqual([5, 3]);
    fireEvent.pointerEnter(cardOf("eta"), mouse);
    expect(expanded()).toEqual(["eta"]);
  });

  it("stands the cards straight in one scrolling row when narrow, where a tap opens", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(351);
    const { region, onOpen } = fan([...five, "zeta", "eta"]);
    expect(region.dataset.layout).toBe("strip");
    expect(region.querySelectorAll("ul")).toHaveLength(1);
    expect(region.querySelector("[data-ui=fan-pose]")).toBeNull();
    fireEvent.pointerEnter(cardOf("alpha"), mouse);
    expect(expanded()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Card eta" }));
    expect(onOpen).toHaveBeenCalledWith("eta");
  });
});

describe("poseFor", () => {
  it("rests straight and scaled down into its place", () => {
    expect(poseFor(false, 200)).toEqual({ y: 0, rotate: 0, scale: 1 / SCALE });
  });

  it("expanded is full size and a little up", () => {
    expect(poseFor(true, 200)).toEqual({ y: -8, rotate: 0, scale: 1 });
  });
});

describe("the row's sizes", () => {
  it.each([
    { width: STRIP_BELOW, want: 3 },
    { width: 1024, want: 5 },
    { width: 1400, want: 6 },
    { width: 2400, want: 6 },
  ])("takes at most $want cards to a row at $width px", ({ width, want }) => {
    expect(rowSizeFor(width)).toBe(want);
  });

  it.each([STRIP_BELOW, 900, 1180, 1600, 2400].flatMap((width) => [1, 3, 5, 6].filter((c) => c <= rowSizeFor(width)).map((count) => ({ width, count }))))(
    "$count cards at $width px: between the smallest and largest size, and the row fits the page",
    ({ width, count }) => {
      const card = cardWidthFor(width, count);
      expect(card).toBeGreaterThanOrEqual(MIN_CARD);
      expect(card).toBeLessThanOrEqual(MAX_CARD);
      // The cards and the gaps between them, with an expanded card's room on either side.
      expect(count * card + (count - 1) * card * GAP).toBeLessThanOrEqual(width + 0.01);
    },
  );
});
