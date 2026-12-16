import { Code2, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { isTyping } from "../../app/shortcuts";
import { StatusMark } from "@/components/ui/status-mark";
import { vscodeRepo } from "../project/vscode-links";
import type { GitRepo } from "../../lib/git";
import type { Repo } from "../../lib/types";
import { filterActive, filterRows, gitLabel, isNonDev, noFilter, repoRows, sharedPrefix, type RepoFilter, type RepoRow } from "./repo-rows";

const th = "h-auto px-3 py-2 text-start font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3";
const td = "px-3 py-2 align-middle";

function Chip({ on, onClick, children, count }: Readonly<{ on: boolean; onClick: () => void; children: React.ReactNode; count: number }>) {
  return (
    <Button variant="plain" aria-pressed={on} onClick={onClick} data-ui="repo-chip">
      {children}
      <span data-ui="repo-chip-count">{count}</span>
    </Button>
  );
}

function Row({ row, prefix, root }: Readonly<{ row: RepoRow; prefix: string; root?: string }>) {
  const { repo, type, git } = row;
  const label = gitLabel(git);
  const dim = prefix !== "" && repo.id.startsWith(prefix);
  return (
    <TableRow data-ui="repo-row" className="border-0 hover:bg-transparent">
      <TableCell className={`${td} whitespace-nowrap font-mono text-[13px]`}>
        {dim && <span className="text-ink-3">{prefix}</span>}
        <b className="font-semibold text-ink">{dim ? repo.id.slice(prefix.length) : repo.id}</b>
      </TableCell>
      <TableCell className={td}>
        <span data-ui="repo-type" className="font-mono text-[12px]">{type}</span>
      </TableCell>
      <TableCell className={`${td} whitespace-nowrap font-mono text-[12.5px] text-ink-2`}>{git?.work?.branch ?? <span className="text-ink-3">–</span>}</TableCell>
      <TableCell className={`${td} whitespace-nowrap text-[13px]`}>
        {label.tone === "none" ? (
          <span className="inline-flex items-center gap-1.5 text-ink-3">
            <StatusMark level="warn" />
            no .git
          </span>
        ) : (
          <span data-ui="repo-git" data-tone={label.tone}>
            {label.text}
          </span>
        )}
      </TableCell>
      <TableCell className={`${td} max-w-64 truncate font-mono text-[12.5px] text-ink-3`} title={repo.remote}>
        {repo.remote ?? "–"}
      </TableCell>
      {root && (
        <TableCell className={`${td} w-0 text-end`}>
          <a href={vscodeRepo(root, repo.path)} data-ui="repo-vscode" title={`Open ${repo.id} in VS Code`} aria-label={`Open ${repo.id} in VS Code`}>
            <Code2 size={14} aria-hidden />
            Open
          </a>
        </TableCell>
      )}
    </TableRow>
  );
}

/** The repos of a workspace: filter by name, type, uncommitted changes or behind; the local-only ones come last. */
export function RepoTable({ workspace, repos, git, root }: Readonly<{ workspace: string; repos: Repo[]; git: GitRepo[]; /** The folder that holds the repos: adds an Open in VS Code link to each. */ root?: string }>) {
  const [filter, setFilter] = useState<RepoFilter>(noFilter);
  const search = useRef<HTMLInputElement>(null);
  // "/" jumps to the search box, as on most sites; Esc in the box clears it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || isTyping(e.target)) return;
      e.preventDefault();
      search.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const rows = useMemo(() => repoRows(repos, git), [repos, git]);
  const shown = filterRows(rows, filter);
  const prefix = useMemo(() => sharedPrefix(repos.map((r) => r.id)), [repos]);

  const types = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of rows) n.set(r.type, (n.get(r.type) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [rows]);
  const changed = rows.filter((r) => (r.git?.work?.changed ?? 0) > 0).length;
  const behind = rows.filter((r) => (r.git?.work?.behind ?? 0) > 0).length;
  const nonDev = rows.filter((r) => isNonDev(r)).length;
  const attention = git.filter((g) => g.state !== "ok" && g.state !== "no-remote" && g.state !== "missing").length;

  const tracked = shown.filter((r) => !r.repo.local_only);
  const local = shown.filter((r) => r.repo.local_only);
  const flip = (t: string) => setFilter((f) => ({ ...f, types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] }));

  if (repos.length === 0) return <p className="m-0 py-4 text-[14px] text-ink-3">This workspace has no repositories yet. Add some in its file.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div data-ui="repo-filterbar" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <InputGroup data-ui="repo-search">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={filter.text}
            onChange={(e) => setFilter((f) => ({ ...f, text: e.target.value }))}
            placeholder="Filter repositories"
            aria-label="Filter repositories"
            title="Press / to search, Esc to clear"
            ref={search}
            onKeyDown={(e) => {
              if (e.key === "Escape" && filter.text !== "") {
                e.preventDefault();
                setFilter((f) => ({ ...f, text: "" }));
              }
            }}
          />
        </InputGroup>
        <span data-ui="repo-count" aria-live="polite">
          {shown.length} / {rows.length} repos
        </span>
        <div data-ui="repo-filters" className="ms-auto flex flex-wrap items-center justify-end gap-2">
        {types.map(([t, n]) => (
          <Chip key={t} on={filter.types.includes(t)} onClick={() => flip(t)} count={n}>
            {t}
          </Chip>
        ))}
        <span aria-hidden data-ui="repo-divider" />
        <Chip on={filter.changed} onClick={() => setFilter((f) => ({ ...f, changed: !f.changed }))} count={changed}>
          Uncommitted changes
        </Chip>
        <Chip on={filter.nonDev} onClick={() => setFilter((f) => ({ ...f, nonDev: !f.nonDev }))} count={nonDev}>
          Non-dev
        </Chip>
        <Chip on={filter.behind} onClick={() => setFilter((f) => ({ ...f, behind: !f.behind }))} count={behind}>
          Behind
        </Chip>
        {filterActive(filter) && (
          <Button variant="plain" onClick={() => setFilter(noFilter)} data-ui="repo-clear">
            Clear
          </Button>
        )}
        </div>
      </div>

      {attention > 0 && (
        <output className="m-0 flex items-center gap-2 bg-fill px-3 py-2 text-[13px] text-ink-2">
          <StatusMark level="warn" />
          <span className="flex-1">{attention === 1 ? "1 repository needs" : `${attention} repositories need`} a look at its remote or GitHub profile.</span>
          <Link viewTransition to="/repos" className="font-medium text-ink underline underline-offset-2">
            Open Repositories
          </Link>
        </output>
      )}

      {shown.length === 0 ? (
        <p className="m-0 py-4 text-[14px] text-ink-3">No repository matches.</p>
      ) : (
        <Table data-ui="repo-table" className="text-[14px]" aria-label={`Repositories of ${workspace}`}>
          <TableHeader>
            <TableRow className="border-0 hover:bg-transparent">
              <TableHead className={th}>Repository</TableHead>
              <TableHead className={th}>Type</TableHead>
              <TableHead className={th}>Branch</TableHead>
              <TableHead className={th}>Git</TableHead>
              <TableHead className={th}>Remote</TableHead>
              {root && (
                <TableHead className={th}>
                  <span className="sr-only">VS Code</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {tracked.map((r) => (
              <Row key={r.repo.id} row={r} prefix={prefix} root={root} />
            ))}
            {local.length > 0 && (
              <TableRow className="border-0 hover:bg-transparent">
                <TableCell colSpan={root ? 6 : 5} className="px-3 pb-1 pt-4 text-[12px] font-medium text-ink-3">
                  Local only <span className="font-normal">· no remote, not git repositories</span>
                </TableCell>
              </TableRow>
            )}
            {local.map((r) => (
              <Row key={r.repo.id} row={r} prefix={prefix} root={root} />
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
