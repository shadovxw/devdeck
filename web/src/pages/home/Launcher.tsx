import { Search, Terminal } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";

import { shortcutKeys } from "../../app/shortcuts";
import { workspaceLabel } from "../../app/WorkspaceSwitcher";
import { DotLens } from "../../design/DotLens";
import { EmptyArt } from "../../design/EmptyArt";
import { EmptyOrb } from "../../design/EmptyOrb";
import { Logo } from "../../design/Logo";
import { stagger } from "../../lib/motion";
import { useRuns, useWorkspaces } from "../../lib/queries";
import { useLink } from "../../lib/use-server-link";
import { useUi } from "../../store/ui";
import { introPart } from "./intro-part";
import { orbStatus, searchPages } from "./launch";
import { LaunchMenu } from "./LaunchMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** "Good morning" before noon, "Good afternoon" until six, "Good evening" after. */
export function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 5 || h >= 18) return "Good evening";
  return h < 12 ? "Good morning" : "Good afternoon";
}

/** "SUN 22 NOV", in the language of the page. */
function shortDate(date: Date): string {
  const day = date.toLocaleDateString("en-GB", { weekday: "short" });
  const rest = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${day} ${rest}`.toUpperCase();
}

/**
 * "Where to?": a page search. Typing lists the pages that match (by name, group, or what the page
 * is for); arrows move, Enter opens, Escape clears (and closes when empty). The full palette, with
 * stacks and actions from anywhere, is hub milestone H2.
 */
function WhereTo({ onClose }: Readonly<{ onClose: () => void }>) {
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = searchPages(query);
  const open = results.length > 0;
  const current = Math.min(active, results.length - 1);

  const go = (path: string) => navigate(path, { viewTransition: true });

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && open) {
      e.preventDefault();
      setActive((current + 1) % results.length);
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      setActive((current - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      go(results[current].path);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      if (query) setQuery("");
      else onClose();
    }
  }

  return (
    <div data-ui="where-to" className="relative w-full max-w-[640px]">
      <label data-ui="where-to-bar" className="flex h-[60px] items-center gap-3 px-5">
        <Search size={18} aria-hidden className="shrink-0 text-ink-3" />
        <Input
          type="text"
          role="combobox"
          aria-label="Where to?"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open ? `${listId}-${current}` : undefined}
          placeholder="Where to?"
          autoComplete="off"
          spellCheck={false}
          // The search opens on purpose (the chip or Ctrl K), so it takes the focus.
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => !query && onClose()}
          className="h-auto min-w-0 flex-1 bg-transparent p-0 hover:bg-transparent"
        />
      </label>
      <ul id={listId} role="listbox" aria-label="Pages" hidden={!open} data-ui="where-to-list" className="absolute inset-x-0 top-full z-20 m-0 mt-1 list-none p-1">
        {results.map((item, i) => {
          const Icon = item.icon;
          const keys = shortcutKeys(item.path);
          return (
            <li
              key={item.path}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === current}
              data-active={i === current || undefined}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(item.path)}
              className="flex cursor-pointer items-center gap-3 px-3 py-2 text-base text-ink-2 data-[active]:bg-fill data-[active]:text-ink"
            >
              <Icon size={16} aria-hidden className="shrink-0 text-ink-3" />
              <span className="flex-1 truncate">{item.label}</span>
              <span className="font-mono text-label uppercase tracking-[0.08em] text-ink-3">{item.parent ?? item.group}</span>
              {keys && (
                <span aria-hidden className="inline-flex gap-0.5 font-mono text-label">
                  {keys.map((k) => (
                    <kbd key={k} className="bg-fill px-1 py-px text-ink-2">
                      {k}
                    </kbd>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** How long the pick's flight to the page takes, with room to spare (pieces.css, launch-pick). */
const LAUNCH_MS = 1200;

/**
 * Picking a page: its name flies into the new page's title and its number into the breadcrumb,
 * as the sidebar slides in (dev-plans/2026-11-29-cyber-ui). Each node here and its place on the
 * next page share one view-transition name for that one change.
 */
function launch(e: MouseEvent<HTMLAnchorElement>) {
  const name = e.currentTarget.querySelector<HTMLElement>('[data-ui="menu-name"]') ?? e.currentTarget;
  name.style.setProperty("view-transition-name", "launch-pick");
  // A sub-page's button has no number.
  e.currentTarget.querySelector<HTMLElement>('[data-ui="menu-num"]')?.style.setProperty("view-transition-name", "launch-num");
  const root = document.documentElement;
  root.dataset.launch = "";
  globalThis.setTimeout(() => delete root.dataset.launch, LAUNCH_MS);
}

/**
 * Home: the launcher, with no sidebar (dev-plans/2026-11-28-home-split-index). The orb stands
 * large on the left, whole, and every page is a numbered list beside it (LaunchMenu.tsx),
 * over a dot grid with a lens that follows the pointer. Picking a page carries its name into that
 * page's title, as the sidebar slides in. The same every time; what runs now is on Overview. Ctrl K (or the
 * chip) searches the pages by name.
 */
export function Launcher() {
  const name = useUi((s) => s.name.trim());
  const workspaces = useWorkspaces();
  const runs = useRuns();
  const link = useLink();
  const orb = link.view === "reconnecting" ? { state: "warn" as const, text: "Thinking · Reconnecting" } : orbStatus(runs.data);
  const date = new Date();
  const running = (runs.data?.length ?? 0) > 0;
  const [searching, setSearching] = useState(false);
  const chip = useRef<HTMLButtonElement>(null);
  const column = useRef<HTMLDivElement>(null);

  // Ctrl K (or Cmd K) opens the page search, here on Home.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The orb's line leads on: to Overview while stacks run; with no workspace yet, to Workspaces,
  // whose hero has the orb too, so it is carried across (P9c).
  let goTo: { to: string; title: string; text?: string } | undefined;
  if (orb.state === "warn") goTo = undefined;
  else if (running) goTo = { to: "/overview", title: "Open Overview" };
  else if (workspaces.data?.length === 0) goTo = { to: "/workspaces", title: "Set up a project", text: "Idle · Set up a project" };

  return (
    <div data-ui="launcher">
      <DotLens keepClear={column} />
      {/* A little later than the rest, so the intro's mark has left the corner first. */}
      <header data-ui="launcher-head" className="enter" {...introPart(3, "fade", stagger(0))}>
        <div className="flex flex-col gap-2">
          <span data-ui="launcher-mark">
            <Logo className="size-full" />
          </span>
          <span data-ui="kicker">
            {workspaces.data?.length === 0 ? "No project yet" : `Project · ${workspaceLabel(workspaces.data)}`} · {shortDate(date)}
          </span>
        </div>
        <Button variant="plain" ref={chip} data-ui="launcher-search" onClick={() => setSearching(true)} title="Find a page by name" aria-keyshortcuts="Control+K">
          Ctrl K
        </Button>
      </header>

      {searching && (
        <div data-ui="where-to-layer">
          <WhereTo
            onClose={() => {
              setSearching(false);
              chip.current?.focus();
            }}
          />
        </div>
      )}

      <div data-ui="launcher-orb">
        <EmptyOrb size="launcher" state={orb.state} fallback={<EmptyArt centerIcon={Terminal} />} />
      </div>
      {goTo ? (
        <Link to={goTo.to} viewTransition data-ui="orb-state" data-state={orb.state} title={goTo.title} className="enter hover:text-ink" {...introPart(6, "slide", stagger(2))}>
          <span data-ui="orb-mark" aria-hidden />
          {goTo.text ?? orb.text}
        </Link>
      ) : (
        <span data-ui="orb-state" data-state={orb.state} className="enter" {...introPart(6, "slide", stagger(2))}>
          <span data-ui="orb-mark" aria-hidden />
          {orb.text}
        </span>
      )}

      <div ref={column} data-ui="launcher-column">
        <div data-ui="launcher-intro" className="enter" {...introPart(1, "slide", stagger(1))}>
          <h1 data-ui="greeting" className="m-0">
            {greeting(date)}
            {name && `, ${name}`}
            <span aria-hidden>.</span>
          </h1>
          <p data-ui="launcher-about" className="m-0">
            Link your repos, run their stacks, watch logs and health.
          </p>
        </div>
        <LaunchMenu onPick={launch} />
      </div>
    </div>
  );
}
