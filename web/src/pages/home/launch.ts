import { HOME_GROUP, NAV, NAV_ITEMS, sidebarPathOf, type NavItem } from "../../app/nav";
import type { OrbState } from "../../design/orb/model";
import { isProblem } from "../../lib/runs";
import type { RunStatus } from "../../lib/types";

/** How well a page matches what was typed: lower is better, undefined is no match. */
function rank(item: NavItem, q: string): number | undefined {
  const label = item.label.toLowerCase();
  if (label.startsWith(q)) return 0;
  if (label.split(/\s+/).some((w) => w.startsWith(q))) return 1;
  if (label.includes(q)) return 2;
  if (item.group.toLowerCase().startsWith(q) || item.parent?.toLowerCase().startsWith(q)) return 3;
  if (item.empty && `${item.empty.headline} ${item.empty.text}`.toLowerCase().includes(q)) return 4;
  return undefined;
}

/**
 * The pages "Where to?" offers for what was typed: built pages only, Home left out (you are on
 * it), best match first, at most `limit`. Nothing typed, nothing offered.
 */
export function searchPages(query: string, items = NAV_ITEMS, limit = 7): NavItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return items
    .filter((i) => i.built && i.path !== "/")
    .map((item, order) => ({ item, order, r: rank(item, q) }))
    .filter((x): x is { item: NavItem; order: number; r: number } => x.r !== undefined)
    .sort((a, b) => a.r - b.r || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.item);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * What the launcher's orb does and the line under it. It "thinks" only while devdeck is really
 * working (a stack starting or stopping); otherwise it idles and the line says what runs.
 */
export function orbStatus(runs: RunStatus[] | undefined): { state: OrbState; text: string } {
  if (!runs) return { state: "idle", text: "Idle" };
  const busy = runs.find((r) => r.state === "starting" || r.state === "stopping");
  if (busy) return { state: "thinking", text: `Thinking · ${busy.state === "starting" ? "starting" : "stopping"} ${busy.stack}` };
  if (runs.length === 0) return { state: "idle", text: "Idle · Ready" };
  const problems = runs.reduce((n, r) => n + r.services.filter(isProblem).length, 0);
  if (problems > 0) return { state: "idle", text: `Idle · ${plural(problems, "service needs", "services need")} a look` };
  return { state: "idle", text: `Idle · ${plural(runs.length, "project", "projects")} running` };
}

/** The colour family of a group on Home's menu: Work the link colour, Run the accent, System the gradient's middle. */
export type LaunchTone = "work" | "run" | "system" | "data" | "automate";

const TONES: Record<string, LaunchTone> = { devdeck: "run", Work: "work", Run: "run", Data: "data", Automate: "automate", System: "system" };

/** One page on Home's menu: its number, and the built pages of its family, offered while it is selected. */
export type MenuEntry = { item: NavItem; index: number; subs: NavItem[] };

/** A group of the menu. Overview's has no name: it sits above the groups, with no heading. */
export type MenuGroup = { name?: string; blurb?: string; tone: LaunchTone; entries: MenuEntry[] };

/**
 * Home's menu (dev-plans/2026-11-28-home-split-index): every built sidebar page but Home, in the
 * sidebar's order and groups, numbered from the top. Built from nav.ts, so a new page shows up by
 * itself.
 */
export function menuGroups(groups = NAV): MenuGroup[] {
  let index = 0;
  return groups
    .map((g) => ({
      name: g.name === HOME_GROUP ? undefined : g.name,
      blurb: g.name === HOME_GROUP ? undefined : g.blurb,
      tone: TONES[g.name] ?? ("run" as const),
      entries: g.items
        .filter((i) => i.built && i.path !== "/")
        .map((item) => ({ item, index: index++, subs: (item.children ?? []).filter((c) => c.built) })),
    }))
    .filter((g) => g.entries.length > 0);
}

/** A menu entry's number as it is written ("02"). */
export const menuDigits = (index: number): string => String(index).padStart(2, "0");

/** The number Home's menu gives the page, or its family's first page; none for a page the menu doesn't list. */
export function menuNumber(pathname: string): string | undefined {
  const path = sidebarPathOf(pathname);
  const entry = menuGroups()
    .flatMap((g) => g.entries)
    .find((e) => e.item.path === path);
  return entry && menuDigits(entry.index);
}
