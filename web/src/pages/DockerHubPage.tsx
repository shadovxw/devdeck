import { useState, type ReactNode } from "react";

import { navByPath } from "../app/nav";
import { PageHeader } from "@/components/ui/page-header";
import { pill, pillDanger, pillInput } from "../design/pills";
import {
  useDeleteBuildSecret,
  useDocker,
  useSetBuildSecret,
} from "../lib/docker";
import { stagger } from "../lib/motion";
import { DockerAccounts } from "./connections/DockerAccounts";
import { Mark } from "./connections/parts";

function Section({ title, hint, children }: Readonly<{ title: string; hint?: string; children: ReactNode }>) {
  return (
    <section aria-label={title} className="enter mt-4 flex flex-col gap-3 rounded-ctl bg-inset p-5" style={{ ...stagger(1) }}>
      <div>
        <h2 className="m-0 text-base font-medium text-ink">{title}</h2>
        {hint && <p className="m-0 mt-1 text-sm text-ink-3">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function BuildSecrets() {
  const q = useDocker();
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const set = useSetBuildSecret();
  const del = useDeleteBuildSecret();
  const secrets = q.data?.build_secrets ?? [];

  return (
    <>
      {secrets.length === 0 ? (
        <p className="m-0 text-sm text-ink-3">No build secrets yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {secrets.map((s) => (
            <li key={s.name} className="flex flex-wrap items-center gap-3 border-t border-line py-2 first:border-t-0">
              <span className="font-mono text-base text-ink">{s.name}</span>
              <Mark ok={s.value_set}>{s.value_set ? "Value saved" : "No value"}</Mark>
              <span className="flex-1" />
              {removing === s.name ? (
                <span className="inline-flex items-center gap-2 text-base text-ink-2">
                  Remove {s.name}?
                  <button
                    type="button"
                    className={pillDanger}
                    onClick={() => {
                      del.mutate(s.name);
                      setRemoving(null);
                    }}
                  >
                    Remove
                  </button>
                  <button type="button" className={pill} onClick={() => setRemoving(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className={pillDanger} aria-label={`Remove ${s.name}`} onClick={() => setRemoving(s.name)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        aria-label="Save a build secret"
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          set.mutate(
            { name, value },
            {
              onSuccess: () => {
                setName("");
                setValue(""); // never kept in the page once it is saved
              },
            },
          );
        }}
      >
        <label className="flex flex-col gap-1 text-sm text-ink-3" title="The name a workspace file uses: secrets: [{id: ..., from: keyring, name: this name}].">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="npm-token" spellCheck={false} autoComplete="off" className={`${pillInput} w-44 font-mono`} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-ink-3">
          Value
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder="the secret"
            className={`${pillInput} w-64 font-mono`}
          />
        </label>
        <button type="submit" disabled={!name || !value || set.isPending} className={pill}>
          Save secret
        </button>
        {(set.error ?? del.error) && (
          <p role="alert" className="m-0 basis-full text-base text-ink">
            {(set.error ?? del.error)?.message}
          </p>
        )}
      </form>
    </>
  );
}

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

      <div className="enter mt-4" style={stagger(1)}>
        <DockerAccounts accounts={accounts} loaded={q.data !== undefined} />
      </div>

      <Section
        title="Build secrets"
        hint="Values an image's Dockerfile asks for while it builds (RUN --mount=type=secret), such as a package token. A workspace file names a secret; the value stays here, in your keychain. A GitHub token needs no entry: devdeck uses the GitHub account that owns the repository."
      >
        <BuildSecrets />
      </Section>
    </>
  );
}
