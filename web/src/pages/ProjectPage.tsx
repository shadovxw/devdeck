import { Code2, Container, Database, LayoutDashboard, Play, ScrollText, Settings as SettingsIcon, SquareTerminal, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { InTopBar, InTopBarEnd } from "../app/crumb-slot";
import { navByPath } from "../app/nav";
import { FloatingDock } from "@/components/ui/floating-dock";
import { QuietEmpty } from "../design/EmptyState";
import { useCurrentProject } from "../lib/current-project";
import { useGitRepos } from "../lib/git";
import { stagger } from "../lib/motion";
import { useRuns, useWorkspace } from "../lib/queries";
import { ProjectDatabases } from "./project/ProjectDatabases";
import { ProjectHeader } from "./project/ProjectHeader";
import { ProjectLogs } from "./project/ProjectLogs";
import { ProjectOverview } from "./project/ProjectOverview";
import { ProjectRun } from "./project/ProjectRun";
import { ProjectScripts } from "./project/ProjectScripts";
import { ProjectVSCode } from "./project/ProjectVSCode";
import { ImagesView } from "./ImagesPage";
import { RepoTable } from "./workspaces/RepoTable";
import { Problems, Settings } from "./workspaces/WorkspaceDetail";

/** The project's sections (dev-plans/2026-11-22-projects §4.3). */
const TABS = ["overview", "code", "run", "databases", "logs", "images", "scripts", "problems", "settings"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => TABS.includes(v as Tab);

/** Where a project's crumbs start: Work / Projects. */
function Crumbs({ name }: Readonly<{ name: string }>) {
  const list = navByPath("/workspaces");
  return (
    <InTopBar>
    <nav aria-label="Breadcrumb" data-ui="crumbs" className="enter text-[13px] text-ink-3" style={stagger(0)}>
      {list.group}
      <span className="mx-2" aria-hidden>
        /
      </span>
      <Link to={list.path} viewTransition className="hover:text-ink hover:underline">
        {list.label}
      </Link>
      <span className="mx-2" aria-hidden>
        /
      </span>
      <span className="font-medium text-ink">{name}</span>
    </nav>
    </InTopBar>
  );
}

/**
 * One project on its own page (dev-plans/2026-11-22-projects §4.3, PJ2): the design's header with
 * its state, run mode, Start/Stop and VS Code, then its sections as tabs: an overview canvas (PJ8), the code (repos and
 * their git state), how it runs (each run mode with its services in start order), its logs,
 * problems in its files, and settings. The open tab is in the address (?tab=run).
 */
export function ProjectPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const project = useWorkspace(id);
  const runs = useRuns();
  const git = useGitRepos();
  // Opening a project makes it the current one: Logs and Health follow it.
  const setCurrent = useCurrentProject((s) => s.set);
  useEffect(() => {
    if (project.data) setCurrent(id);
  }, [id, project.data, setCurrent]);
  const asked = params.get("tab");
  const tab: Tab = isTab(asked) ? asked : "overview";
  // Once opened, Images stays mounted (hidden): its queue of builds lives in the page.
  const [imagesFor, setImagesFor] = useState<string>();
  if (tab === "images" && imagesFor !== id) setImagesFor(id);

  if (project.isPending) return <output aria-label="Loading project…" className="skeleton block min-h-[460px] w-full flex-1" />;
  if (project.isError || !project.data) {
    return (
      <>
        <Crumbs name={id} />
        <p className="mt-6 text-ink-3">Could not load this project.</p>
      </>
    );
  }

  const d = project.data;
  const own = d.source === "local";
  const repos = d.workspace?.repos ?? [];
  const icon = { size: 18, "aria-hidden": true } as const;
  const items = [
    { value: "overview" as const, label: "Overview", icon: <LayoutDashboard {...icon} /> },
    { value: "code" as const, label: "Code", icon: <Code2 {...icon} />, count: repos.length },
    { value: "run" as const, label: "Run", icon: <Play {...icon} />, count: d.stacks.length },
    { value: "databases" as const, label: "Databases", icon: <Database {...icon} /> },
    { value: "logs" as const, label: "Logs", icon: <ScrollText {...icon} /> },
    { value: "images" as const, label: "Images", icon: <Container {...icon} /> },
    { value: "scripts" as const, label: "Scripts", icon: <SquareTerminal {...icon} /> },
    { value: "problems" as const, label: "Problems", icon: <TriangleAlert {...icon} />, count: d.issues.length },
    { value: "settings" as const, label: "Settings", icon: <SettingsIcon {...icon} /> },
  ];

  return (
    <div data-ui="project-page" className="flex min-h-0 flex-1 flex-col gap-6">
      <Crumbs name={d.name} />
      <ProjectHeader project={d} />

      <section aria-label={`Details of ${d.name}`} className="enter flex min-h-0 flex-1 flex-col gap-5" style={stagger(1)}>
        <InTopBarEnd>
          <FloatingDock label="Project sections" value={tab} onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })} items={items} />
        </InTopBarEnd>

        <div role="tabpanel" aria-label={tab} className="flex min-h-0 flex-1 flex-col">
          {tab === "overview" && <ProjectOverview project={d} runs={runs.data ?? []} onOpen={(t) => setParams({ tab: t }, { replace: true })} />}

          {tab === "code" && (
            <div className="flex flex-col gap-4">
              <ProjectVSCode workspace={id} example={!own} />
              <RepoTable workspace={id} repos={repos} root={d.root_path} git={(git.data ?? []).filter((g) => g.workspace === id)} />
            </div>
          )}

          {tab === "run" && <ProjectRun project={d} runs={runs.data ?? []} />}

          {tab === "logs" &&
            (d.stacks.length === 0 ? (
              <QuietEmpty line="Nothing to stream · this project has no stacks yet" action={{ label: "Add a stack", to: `/workspaces/${encodeURIComponent(id)}?tab=run` }} />
            ) : (
              <ProjectLogs project={d} runs={runs.data ?? []} />
            ))}

          {tab === "databases" && <ProjectDatabases workspace={id} />}
          {imagesFor === id && (
            <div hidden={tab !== "images"}>
              <ImagesView key={id} workspace={id} />
            </div>
          )}
          {tab === "scripts" && <ProjectScripts workspace={id} example={d.source === "example"} />}
          {tab === "problems" && <Problems id={id} issues={d.issues} mine={own} />}
          {tab === "settings" && <Settings id={id} d={d} mine={own} onDeleted={() => navigate("/workspaces", { replace: true, viewTransition: true })} />}
        </div>
      </section>
    </div>
  );
}
