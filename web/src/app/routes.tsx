import { Compass, House } from "lucide-react";
import type { ReactElement } from "react";
import type { RouteObject } from "react-router";

import { EmptyState } from "../design/EmptyState";
import { PageHeader } from "../design/PageHeader";
import { ClaudePage } from "../pages/ClaudePage";
import { DockerHubPage } from "../pages/DockerHubPage";
import { ConnectionsPage } from "../pages/ConnectionsPage";
import { GitHubConnectionPage } from "../pages/GitHubConnectionPage";
import { DoctorPage } from "../pages/DoctorPage";
import { DocsPage } from "../pages/DocsPage";
import { FeaturePage } from "../pages/features/FeaturePage";
import { FeaturesPage } from "../pages/features/FeaturesPage";
import { HomePage } from "../pages/HomePage";
import { OverviewPage } from "../pages/OverviewPage";
import { Placeholder } from "../pages/Placeholder";
import { PluginsPage } from "../pages/PluginsPage";
import { HostsPage } from "../pages/HostsPage";
import { ReposPage } from "../pages/ReposPage";
import { SettingsPage } from "../pages/SettingsPage";
import { TrackerPage } from "../pages/TrackerPage";
import { OldPageRedirect } from "../pages/project/OldPageRedirect";
import { WorkspacesPage } from "../pages/WorkspacesPage";
import { WorkspaceEditPage } from "../pages/workspace-edit/WorkspaceEditPage";
import { ProjectPage } from "../pages/ProjectPage";
import { FatalError, PageError } from "./ErrorPages";
import { NAV_ITEMS } from "./nav";
import { Shell } from "./Shell";

// Pages that are built. Every other nav entry gets a placeholder until its phase.
const built: Record<string, ReactElement> = {
  "/plugins": <PluginsPage />,
  "/workspaces": <WorkspacesPage />,
  "/": <HomePage />,
  "/overview": <OverviewPage />,
  "/doctor": <DoctorPage />,
  "/connections": <ConnectionsPage />,
  "/connections/github": <GitHubConnectionPage />,
  "/repos": <ReposPage />,
  "/hosts": <HostsPage />,
  "/claude": <ClaudePage />,
  "/connections/docker": <DockerHubPage />,
  "/docs": <DocsPage />,
  "/settings": <SettingsPage />,
  "/features": <FeaturesPage />,
  "/tracker": <TrackerPage />,
};

function NotFound() {
  return (
    <>
      <PageHeader title="Not found" group="Workspace" />
      <EmptyState
        icon={Compass}
        empty={{
          headline: "This page doesn’t exist",
          text: "The address may be mistyped, or the page has moved.",
          cta: { label: "Back to Home", icon: House, to: "/" },
        }}
      />
    </>
  );
}

export const routes: RouteObject[] = [
  {
    element: <Shell />,
    // The shell itself crashed: no sidebar to show, so a full-window page.
    errorElement: <FatalError />,
    children: [
      {
        // A page crashed: the error shows inside the shell, so the sidebar still works.
        errorElement: <PageError />,
        children: [
          ...NAV_ITEMS.map((item) => ({
            path: item.path,
            element: built[item.path] ?? <Placeholder item={item} />,
          })),
          { path: "/workspaces/:id", element: <ProjectPage /> },
          // Stacks, logs and images are tabs of a project now; old links keep working.
          { path: "/stacks", element: <OldPageRedirect tab="run" /> },
          { path: "/logs", element: <OldPageRedirect tab="logs" /> },
          { path: "/images", element: <OldPageRedirect tab="images" /> },
          { path: "/workspaces/:id/edit", element: <WorkspaceEditPage /> },
          { path: "/features/:workspace/:name", element: <FeaturePage /> },
          { path: "/docs/:id", element: <DocsPage /> },
          // The tracker has its own router for the pages below /tracker.
          { path: "/tracker/*", element: <TrackerPage /> },
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
];
