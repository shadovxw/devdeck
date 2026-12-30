import { FileCode, FolderOpen, FolderSearch, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { IssueList } from "@/components/ui/issue-list";
import { ApiError } from "../../lib/api";
import { RUN_MODE, rowsOf, rowsOk, stackYaml, type Rows } from "../../lib/found";
import { NAME_PATTERN, nameFrom, projectYaml, rootOf } from "../../lib/new-project";
import { useCreateWorkspace, usePickFolder, useScanFolder, useValidateStack, useValidateWorkspace } from "../../lib/queries";
import type { ScanResult } from "../../lib/types";
import { useDebounced } from "../../lib/use-debounced";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FoundServices } from "./FoundServices";

/** A numbered step of the form, framed like the design's board. */
function Step({ n, title, children }: Readonly<{ n: string; title: string; children: React.ReactNode }>) {
  return (
    <section data-ui="new-step" aria-label={title} className="flex flex-col gap-3 p-4">
      <h3 data-ui="new-step-title" className="m-0">
        {n} · {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * New project (dev-plans/2026-11-22-projects §4.2, PJ5), in the drawer: pick a folder, tick what
 * devdeck found in it, name it, create. Under each repo is how it could run (dev-plans/2026-12-30-next-level
 * §3.3): what stays ticked becomes the project's first run mode, so Run works at once. The files are
 * the result, not the first thing shown: "Show the files" reveals them.
 */
export function NewProject({ onCreated }: Readonly<{ onCreated: (id: string) => void }>) {
  const [root, setRoot] = useState("");
  const [found, setFound] = useState<ScanResult>();
  const [off, setOff] = useState<Set<string>>(new Set());
  const [rows, setRows] = useState<Rows>({ services: [], compose: [] });
  const [name, setName] = useState("");
  const [showFile, setShowFile] = useState(false);
  const scan = useScanFolder();
  const pick = usePickFolder();
  const create = useCreateWorkspace();

  const repos = found?.repos.filter((r) => !off.has(r.id)) ?? [];
  const yaml = found ? projectYaml({ name, root: rootOf(found), repos }) : "";
  const repoIds = new Set(repos.map((r) => r.id));
  const stack = stackYaml(rows, repoIds);
  const shownStack = useDebounced(stack, 400);
  const checked = useValidateWorkspace(useDebounced(yaml, 400));
  const checkedStack = useValidateStack("", shownStack);
  const issues = [...(checked.data?.issues ?? []), ...(stack ? (checkedStack.data?.issues ?? []) : [])];
  const nameOk = NAME_PATTERN.test(name);
  // The stack is only ready once what is on screen is what was checked.
  const stackBlocked = stack !== "" && (stack !== shownStack || checkedStack.isFetching || checkedStack.data?.valid !== true);
  const blocked = !found || !nameOk || create.isPending || checked.isPending || checked.data?.valid === false || stackBlocked || !rowsOk(rows, repoIds);
  const running = rows.services.filter((s) => s.on && repoIds.has(s.repo)).length + rows.compose.filter((c) => c.on && repoIds.has(c.repo)).length;

  const scanned = (res: ScanResult) => {
    // A folder with no git repositories comes back with repos: null (an empty list in Go).
    setFound({ ...res, repos: res.repos ?? [] });
    setOff(new Set());
    setRows(rowsOf(res.found ?? []));
    setName(nameFrom(res.name));
  };

  function submitScan(e: FormEvent) {
    e.preventDefault();
    create.reset();
    scan.mutate(root, { onSuccess: scanned });
  }

  /** Choose the folder in the system's own dialog, then look at it straight away. */
  function browse() {
    create.reset();
    pick.mutate(undefined, {
      onSuccess: (res) => {
        if (!res?.path) return; // the dialog was closed without choosing
        setRoot(res.path);
        scan.mutate(res.path, { onSuccess: scanned });
      },
    });
  }

  const toggle = (id: string) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <Step n="01" title="Pick a folder">
        <form onSubmit={submitScan} className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-sm text-ink-3">
            One repo, or the folder that holds several
            <Input value={root} onChange={(e) => setRoot(e.target.value)} placeholder="~/code" spellCheck={false} autoComplete="off" className="font-mono" />
          </label>
          <Button variant="secondary" onClick={browse} disabled={pick.isPending || scan.isPending} title="Choose the folder in a window">
            <FolderOpen size={17} aria-hidden />
            {pick.isPending ? "Waiting for you…" : "Browse…"}
          </Button>
          <Button variant="secondary" type="submit" disabled={!root.trim() || scan.isPending || pick.isPending}>
            <FolderSearch size={17} aria-hidden />
            {scan.isPending ? "Scanning…" : "Scan folder"}
          </Button>
        </form>
        {pick.isPending && (
          <p role="status" className="m-0 text-sm text-ink-3">
            A folder window has opened. If you can’t see it, look for it in the taskbar.
          </p>
        )}
        {pick.isError && (
          <p role="alert" className="m-0 text-base text-critical">
            {pick.error.message}
          </p>
        )}
        {scan.isError && (
          <p role="alert" className="m-0 text-base text-critical">
            {scan.error.message}
          </p>
        )}
        {found && (
          <p data-ui="new-scanned" role="status" className="m-0">
            ✓ Scanned · {found.repos.length} {found.repos.length === 1 ? "repo" : "repos"}
            {found.truncated ? " · only the first 200 kept" : ""}
          </p>
        )}
      </Step>

      {found && (
        <>
          <Step n="02" title="What devdeck found">
            {found.repos.length === 0 ? (
              <p className="m-0 text-sm text-ink-3">No git repositories in this folder. The project can still be created, and repos added to its file later.</p>
            ) : (
              <ul aria-label="Repos found" className="m-0 flex list-none flex-col gap-1 p-0">
                {found.repos.map((r) => (
                  <li key={r.id}>
                    <label data-ui="new-repo" className="flex cursor-pointer items-center gap-3 px-2 py-1.5">
                      <Checkbox checked={!off.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Include ${r.id}`} />
                      <span className="min-w-0 flex-1 truncate text-base text-ink">{r.id}</span>
                      {r.type && <span data-ui="new-repo-type">{r.type}</span>}
                      <span className="hidden max-w-[45%] truncate font-mono text-sm text-ink-3 sm:block">{r.remote ?? "no remote"}</span>
                    </label>
                    {!off.has(r.id) && found.found?.filter((f) => f.repo === r.id).map((f) => <FoundServices key={f.repo} found={f} rows={rows} onChange={setRows} />)}
                  </li>
                ))}
              </ul>
            )}
          </Step>

          <Step n="03" title="Name it">
            <label className="flex flex-col gap-1.5 text-sm text-ink-3">
              Name
              <Input value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={!nameOk} className="font-mono" />
            </label>
            {!nameOk && <p className="m-0 text-sm text-warning">Lower case letters, digits and dashes, starting with a letter.</p>}
            <p className="m-0 text-sm text-ink-3">
              {running > 0 ? `Run starts ${running} ${running === 1 ? "service" : "services"}, as the run mode ${RUN_MODE}.` : "Nothing is ticked to run. You can set that up later."}
            </p>
            <div aria-live="polite">{issues.length > 0 && <IssueList issues={issues} />}</div>
            {create.error && !(create.error instanceof ApiError && create.error.issues.length > 0) && (
              <p role="alert" className="m-0 text-base text-critical">
                {create.error instanceof ApiError ? create.error.message : "The project couldn’t be created."}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => create.mutate({ yaml, stack }, { onSuccess: (sum) => onCreated(sum.id) })} disabled={blocked}>
                <Plus size={18} aria-hidden />
                Create project
              </Button>
              <Button variant="secondary" onClick={() => setShowFile((v) => !v)} aria-expanded={showFile}>
                <FileCode size={15} aria-hidden />
                {showFile ? "Hide" : "Show"} the {stack ? "files" : "file"}
              </Button>
            </div>
            {showFile && (
              <pre data-ui="new-file" aria-label="workspace.yaml" className="m-0 overflow-x-auto p-3 font-mono text-sm leading-5 text-ink-2">
                {yaml}
              </pre>
            )}
            {showFile && stack && (
              <pre data-ui="new-file" aria-label={`stacks/${RUN_MODE}.yaml`} className="m-0 overflow-x-auto p-3 font-mono text-sm leading-5 text-ink-2">
                {stack}
              </pre>
            )}
          </Step>
        </>
      )}
    </div>
  );
}
