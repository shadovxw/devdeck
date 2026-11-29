import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent } from "react";
import { Link } from "react-router";

import { isTyping, shortcutKeys } from "../../app/shortcuts";
import { orbRadiusPx } from "../../design/orb/model";
import { introPart } from "./intro-part";
import { menuGroups, type MenuEntry } from "./launch";
import { threadPath } from "./thread";

type Pick = (e: MouseEvent<HTMLAnchorElement>) => void;

/** Where an element sits inside one of its ancestors, ignoring transforms (an entrance moving it). */
function offsetIn(el: HTMLElement, ancestor: Element): { left: number; top: number } {
  let left = 0;
  let top = 0;
  let at: HTMLElement | null = el;
  while (at && at !== ancestor) {
    left += at.offsetLeft;
    top += at.offsetTop;
    at = at.offsetParent as HTMLElement | null;
  }
  return { left, top };
}

/** One page: its number, name and what it is for; selected, its sub-pages and shortcut too. */
function Row({ entry, active, onSelect, onPick }: Readonly<{ entry: MenuEntry; active: boolean; onSelect: (index: number) => void; onPick: Pick }>) {
  const { item, index, subs } = entry;
  const keys = shortcutKeys(item.path);
  return (
    <li data-ui="menu-item" data-index={index} data-active={active || undefined} data-subs={subs.length > 0 || undefined} onPointerEnter={() => onSelect(index)} onFocus={() => onSelect(index)}>
      <Link to={item.path} viewTransition onClick={onPick} data-ui="menu-link" aria-keyshortcuts={keys?.join(" ")} title={keys ? `${item.label} (${keys.join(" ")})` : item.label}>
        <span data-ui="menu-mark" aria-hidden />
        <span data-ui="menu-num" aria-hidden>
          {String(index).padStart(2, "0")}
        </span>
        <span data-ui="menu-name">{item.label}</span>
        {item.hint && <span data-ui="menu-hint">{item.hint}</span>}
      </Link>
      <span data-ui="menu-extra">
        {subs.map((sub) => {
          const subKeys = shortcutKeys(sub.path);
          return (
            <Link key={sub.path} to={sub.path} viewTransition onClick={onPick} data-ui="menu-sub" title={subKeys ? `${sub.label} (${subKeys.join(" ")})` : sub.label}>
              {sub.label}
            </Link>
          );
        })}
        {keys && (
          <span data-ui="menu-keys" aria-hidden>
            {keys.map((k) => (
              <kbd key={k}>{k}</kbd>
            ))}
          </span>
        )}
      </span>
    </li>
  );
}

/**
 * Home's menu (dev-plans/2026-11-28-home-split-index): the pages as a numbered list in the
 * sidebar's groups. One page is always selected, by hover, focus, the arrow keys or its number: a
 * bar slides to it, a thread runs to the bar from the orb, and its sub-pages and shortcut show.
 * Enter is the focused link's own. G then a page's key jumps from anywhere (app/shortcuts.ts).
 * Nothing here is live: the menu is the same every time.
 */
export function LaunchMenu({ onPick }: Readonly<{ onPick: Pick }>) {
  const groups = menuGroups();
  // The greeting is part 1; each group follows it, and what hangs off the list comes last.
  const last = 2 + groups.length;
  const count = groups.reduce((n, g) => n + g.entries.length, 0);
  const [active, setActive] = useState(0);
  const [engaged, setEngaged] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const beam = useRef<SVGSVGElement>(null);

  const select = (index: number) => {
    setActive(index);
    setEngaged(true);
  };

  // Moves the bar to the selected row, and draws the thread from the orb's edge to it.
  const place = useCallback(() => {
    const menu = nav.current;
    const row = menu?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!menu || !row || !bar.current) return;
    const at = offsetIn(row, menu);
    bar.current.style.transform = `translateY(${at.top}px)`;
    bar.current.style.height = `${row.offsetHeight}px`;
    bar.current.dataset.tone = row.closest<HTMLElement>("[data-tone]")?.dataset.tone ?? "run";

    const home = menu.closest('[data-ui="launcher"]');
    const slot = home?.querySelector<HTMLElement>('[data-ui="launcher-orb"]');
    const svg = beam.current;
    if (!home || !slot || !svg) return;
    const o = offsetIn(slot, home);
    const m = offsetIn(menu, home);
    const d = threadPath(
      { x: o.left + slot.offsetWidth / 2, y: o.top + slot.offsetHeight / 2, r: orbRadiusPx(slot.offsetWidth) },
      { x: m.left - 6, y: m.top + at.top + row.offsetHeight / 2 },
    );
    for (const path of svg.querySelectorAll("path")) {
      path.setAttribute("d", d);
      path.style.setProperty("d", `path("${d}")`); // as a style too, so it slides
    }
  }, [active]);

  const latest = useRef(place);
  useLayoutEffect(() => {
    latest.current = place;
    place();
  }, [place]);

  // Again when the page changes size (the window, the fonts arriving, the orb appearing).
  useEffect(() => {
    const again = () => latest.current();
    const home = nav.current?.closest('[data-ui="launcher"]');
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(again) : undefined;
    if (home) sizes?.observe(home);
    if (nav.current) sizes?.observe(nav.current);
    void document.fonts?.ready.then(again);
    return () => sizes?.disconnect();
  }, []);

  // The arrows move the selection, and a number picks a page by its number.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const menu = nav.current;
      if (!menu || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      let next: number;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        // Where the page scrolls (a narrow window), the arrows scroll it unless the menu has the focus.
        const page = document.documentElement;
        if (!menu.contains(e.target as Node) && page.scrollHeight > page.clientHeight + 1) return;
        next = (active + (e.key === "ArrowDown" ? 1 : -1) + count) % count;
      } else if (/^[0-9]$/.test(e.key) && Number(e.key) < count) {
        next = Number(e.key);
      } else {
        return;
      }
      e.preventDefault();
      menu.querySelector<HTMLElement>(`[data-index="${next}"] [data-ui="menu-link"]`)?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, count]);

  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setEngaged(false);
  };

  return (
    <>
      <nav ref={nav} aria-label="Launch" data-ui="launch-menu" data-engaged={engaged || undefined} onPointerLeave={() => setEngaged(false)} onBlur={onBlur}>
        <div ref={bar} data-ui="menu-bar" aria-hidden {...introPart(last, "fade")} />
        {groups.map((g, i) => (
          <section key={g.name ?? "lead"} data-ui={g.name ? "menu-group" : "menu-lead"} data-tone={g.tone} aria-label={g.name} {...introPart(2 + i)}>
            {g.name && (
              <h2 data-ui="menu-label">
                {"// "}
                {g.name}
                {g.blurb && <small>{g.blurb}</small>}
              </h2>
            )}
            <ul data-ui="menu-list">
              {g.entries.map((entry) => (
                <Row key={entry.item.path} entry={entry} active={entry.index === active} onSelect={select} onPick={onPick} />
              ))}
            </ul>
          </section>
        ))}
      </nav>
      <p data-ui="menu-help" aria-hidden {...introPart(last)}>
        <kbd>↑</kbd>
        <kbd>↓</kbd> move <kbd>↵</kbd> open <kbd>G</kbd> + key jump
      </p>
      <svg ref={beam} data-ui="menu-thread" aria-hidden {...introPart(last, "fade")}>
        <path data-part="line" />
        <path data-part="light" pathLength={100} />
      </svg>
    </>
  );
}
