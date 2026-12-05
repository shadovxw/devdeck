import { LazyMotion } from "motion/react";
import { useEffect, useLayoutEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";

import { cn } from "@/lib/utils";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { World } from "../design/world/World";
import { useDesktopWindow } from "../lib/desktop";
import { useReportUiState } from "../lib/ui-state";
import { useUi } from "../store/ui";
import { AppSidebar } from "./AppSidebar";
import { CrumbSlot, DockSlot } from "./crumb-slot";
import { LinkStrip } from "./LinkStrip";
import { preloadTopOrb, TopOrb } from "./TopOrb";
import { UpdateNotice } from "./UpdateNotice";
import { useOrbFlight, useTravel } from "./use-travel";
import { WindowControls } from "./WindowControls";

function TopBar({ bare, setCrumbs, setDock }: Readonly<{ bare: boolean; setCrumbs: (el: HTMLElement | null) => void; setDock: (el: HTMLElement | null) => void }>) {
  const win = useDesktopWindow();
  const desktop = win !== null;
  const toggleMaximise = () => win?.toggleMaximise();
  // On the bare Home there is no sidebar to toggle; devdeck's own window keeps its buttons.
  if (bare && !desktop) return null;
  return (
    <header
      data-ui="topbar"
      className={cn("sticky top-0 z-10 flex h-14 items-center gap-3 bg-surface-0 px-3 md:px-5", desktop && "drag-region")}
      // In devdeck's own window a double click on the bar maximises it, as on any title bar.
      onDoubleClick={desktop ? (e) => e.target === e.currentTarget && toggleMaximise() : undefined}
    >
      {!bare && <SidebarTrigger title="Expand or collapse the sidebar (Ctrl+B)" />}
      {/* Here and not in the sidebar's header, which the launch intro measures. Home has the big orb. */}
      {!bare && <TopOrb />}
      {/* The workspace switcher is in the sidebar's header (app/WorkspaceSwitcher.tsx). */}
      {/* The page's breadcrumb lands here (app/crumb-slot.tsx). */}
      <div ref={setCrumbs} className="min-w-0 flex-1 truncate" />
      {/* A page's section switcher lands here, at the right (app/crumb-slot.tsx). */}
      <div ref={setDock} className="flex shrink-0 items-center gap-2" />
      <WindowControls />
    </header>
  );
}

/** First tab stop: lets keyboard users jump past the sidebar to the page. Shown only while focused. */
function SkipLink() {
  return (
    <a
      href="#main"
      onClick={(e) => {
        e.preventDefault();
        document.getElementById("main")?.focus();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-primary focus:px-3 focus:py-2 focus:text-base focus:font-medium focus:text-primary-foreground"
    >
      Skip to content
    </a>
  );
}

/**
 * Marks the first moments after the app appears, so blocks marked .enter rise
 * in once (design/motion.css). Set before paint, so nothing flashes first.
 * Later page changes use the page cross-fade instead.
 */
function useFirstLoad() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.first = "";
    const timer = setTimeout(() => delete root.dataset.first, 600);
    return () => {
      clearTimeout(timer);
      delete root.dataset.first;
    };
  }, []);
}

/**
 * Home is the orb launcher, with no sidebar (dev-plans/2026-11-21-portfolio-look §8c):
 * data-home-bare on <html> parks the sidebar off-screen and frees the page's full width, and
 * leaving Home slides the sidebar in (design/pieces.css).
 */
function useBareHome(): boolean {
  const { pathname } = useLocation();
  const bare = pathname === "/";
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (bare) root.dataset.homeBare = "";
    else delete root.dataset.homeBare;
    return () => {
      delete root.dataset.homeBare;
    };
  }, [bare]);
  return bare;
}

// What the sliding marks need (design/SlidingMark.tsx), split out of the first load.
const loadMotionFeatures = () => import("../lib/motion-features").then((mod) => mod.default);

export function Shell() {
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const setSidebarOpen = useUi((s) => s.setSidebarOpen);
  const bare = useBareHome();
  // A project's page fills the screen below the top bar, so its canvas can take all the space left.
  const fill = /^\/workspaces\/[^/]+\/?$/.test(useLocation().pathname);
  const [crumbs, setCrumbs] = useState<HTMLElement | null>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useFirstLoad();
  useTravel();
  useOrbFlight(bare);
  useEffect(preloadTopOrb, []);
  useReportUiState();
  return (
    <CrumbSlot.Provider value={crumbs}>
    <DockSlot.Provider value={dock}>
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <SkipLink />
      {/* Behind everything, and here so that no page change remounts it. */}
      <World />
      <AppSidebar />
      {/* The top bar is a banner, so it sits beside <main>, not inside it. */}
      {/* No background of its own: the page's colour is behind it, with the vignette between (looks.css). */}
      <div className="relative flex min-h-svh min-w-0 flex-1 flex-col">
        <TopBar bare={bare} setCrumbs={setCrumbs} setDock={setDock} />
        <LinkStrip />
        {/* Home has its own view-transition name, so leaving it is a scene change, not a page fade (motion.css). */}
        <main
          id="main"
          tabIndex={-1}
          style={bare ? { viewTransitionName: "home" } : undefined}
          className={cn("page-area mx-auto w-full max-w-[clamp(1440px,86vw,1920px)] px-3 py-3 outline-none md:px-5 md:py-4", fill && "flex flex-1 flex-col")}
        >
          <LazyMotion features={loadMotionFeatures}>
            <Outlet />
          </LazyMotion>
        </main>
      </div>
      <UpdateNotice />
    </SidebarProvider>
    </DockSlot.Provider>
    </CrumbSlot.Provider>
  );
}
