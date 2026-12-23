import { navByPath } from "../app/nav";
import { PageHeader } from "@/components/ui/page-header";
import { useDocker } from "../lib/docker";
import { stagger } from "../lib/motion";
import { BuildSecrets } from "./connections/BuildSecrets";
import { DockerAccounts } from "./connections/DockerAccounts";

/** Docker Hub accounts and the secrets a build asks for. Tokens and values go to the OS keychain and are never shown again. */
export function DockerHubPage() {
  const item = navByPath("/connections/docker");
  const q = useDocker();
  const accounts = q.data?.accounts ?? [];

  return (
    <>
      <PageHeader
        title={item.label}
        group={item.group}
        parent={item.parent}
        parentTo="/connections"
        description="The Docker Hub accounts devdeck pushes images with. Each repository is pushed with the account that owns its namespace."
      />

      {q.data && !q.data.docker_installed && (
        <p role="status" className="enter mt-4 rounded-ctl bg-fill p-3 text-base text-ink-2" style={stagger(1)}>
          Docker isn’t installed, or isn’t on the PATH. Install Docker Desktop to build images.
        </p>
      )}
      {q.isError && (
        <p role="alert" className="mt-4 text-base text-ink">
          The Docker accounts couldn’t be read: {q.error.message}
        </p>
      )}

      <div className="enter mt-4 flex flex-col gap-4" style={stagger(1)}>
        <DockerAccounts accounts={accounts} loaded={q.data !== undefined} />
        <BuildSecrets secrets={q.data?.build_secrets ?? []} loaded={q.data !== undefined} />
      </div>
    </>
  );
}
