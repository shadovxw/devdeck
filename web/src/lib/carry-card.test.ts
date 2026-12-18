import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { carryCard, landCard, leaveProject } from "./carry-card";

function card(key: string) {
  const el = document.createElement("li");
  el.dataset.ui = "fan-card";
  el.dataset.key = key;
  document.body.append(el);
  return el;
}

/** Whether a naming rule is on for this card (jsdom has no view transitions to ask). */
function named(doc: Document, el: HTMLElement): boolean {
  return [...doc.querySelectorAll("style[data-carry]")].some((r) => r.textContent?.includes(`data-key="${el.dataset.key}"`));
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  document.head.querySelectorAll("style[data-carry]").forEach((r) => r.remove());
  delete document.documentElement.dataset.effects;
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.projectOpen;
});

describe("carryCard", () => {
  it("names the opened card for the change, then takes the name off", () => {
    document.documentElement.dataset.effects = "full";
    const a = card("demo-a");
    const b = card("demo-b");
    carryCard("demo-b");
    expect(named(document, b)).toBe(true);
    expect(named(document, a)).toBe(false);
    expect("projectOpen" in document.documentElement.dataset).toBe(true);
    vi.advanceTimersByTime(1100);
    expect(named(document, b)).toBe(false);
    expect("projectOpen" in document.documentElement.dataset).toBe(false);
  });

  it.each([["reduced"], [undefined]])("does nothing at Effects %s", (effects) => {
    if (effects) document.documentElement.dataset.effects = effects;
    const el = card("demo-a");
    carryCard("demo-a");
    expect(named(document, el)).toBe(false);
    expect("projectOpen" in document.documentElement.dataset).toBe(false);
  });

  it("does nothing when no card is on screen", () => {
    document.documentElement.dataset.effects = "full";
    carryCard("demo-a");
    expect("projectOpen" in document.documentElement.dataset).toBe(false);
  });
});

describe("leaveProject and landCard", () => {
  beforeEach(() => {
    document.documentElement.dataset.effects = "full";
  });
  afterEach(() => {
    delete document.documentElement.dataset.projectClose;
  });

  it("names the card of the project that was just left, then takes the name off", () => {
    const a = card("demo-a");
    const b = card("demo-b");
    leaveProject("demo-b", 1000);
    landCard(document.documentElement, 1200);
    expect(named(document, b)).toBe(true);
    expect(named(document, a)).toBe(false);
    expect("projectClose" in document.documentElement.dataset).toBe(true);
    vi.advanceTimersByTime(1100);
    expect(named(document, b)).toBe(false);
    expect("projectClose" in document.documentElement.dataset).toBe(false);
  });

  it("does nothing when the project was left a while ago, or never", () => {
    const a = card("demo-a");
    landCard(document.documentElement, 1200);
    leaveProject("demo-a", 1000);
    landCard(document.documentElement, 5000);
    expect(named(document, a)).toBe(false);
  });
});
