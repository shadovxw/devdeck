import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./api";

/** An account the GitHub CLI is signed in to. There is never a token in any of these types. */
export type GhAccount = { login: string; active: boolean; scopes: string[]; token_source: string };

export type GitConnection = { id: string; gh_user: string; name?: string; email?: string };

/** A rule: repositories matching `match` (github.com/owner/repo, github.com/owner/* or github.com/*) use `connection`. */
export type GitRule = { match: string; connection: string };

export type GitConfig = { connections: GitConnection[]; rules: GitRule[] };

export type GitOverview = {
  gh_installed: boolean;
  gh_path?: string;
  accounts: GhAccount[];
  connections: (GitConnection & { signed_in: boolean })[];
  rules: GitRule[];
  accounts_error?: string;
};

/** What a connection's token can do on GitHub. */
export type GitCheck = { login: string; scopes: string[] | null; orgs: string[] | null; orgs_note?: string };

export type GitSetup = {
  git_found: boolean;
  applied: boolean;
  /** The devdeck helper configured for github.com now, the program it runs, and whether that file exists. */
  registered: string;
  registered_program: string;
  registered_exists: boolean;
  helper: string;
  commands: string[];
  current_helpers: string[];
  general_helpers: string[];
  use_http_path: string;
  can_undo: boolean;
};

export type RepoState = "ok" | "wrong-identity" | "no-rule" | "no-remote" | "missing" | "other-host";

/** Where a repository stands: its branch, how it compares with its upstream and how many files have changes. */
export type RepoWork = {
  branch: string;
  detached: boolean;
  upstream: string;
  ahead: number;
  behind: number;
  changed: number;
};

/** The git operations the Repositories page runs. Clone is for a repository whose folder is missing. */
export type RepoOpName = "fetch" | "pull" | "push" | "clone";

export type GitRepo = {
  workspace: string;
  workspace_name: string;
  repo: string;
  path: string;
  remote: string;
  connection?: string;
  expected: { name: string; email: string };
  actual: { name: string; email: string };
  state: RepoState;
  /** Absent when the folder isn't a git repository. */
  work?: RepoWork;
  /** The exact commands fetch, pull and push would run, for the ones that can run now. */
  commands?: Partial<Record<"fetch" | "pull" | "push", string>>;
  /** Set when the folder is missing and the workspace names an address that can be cloned. */
  clone?: { remote: string; command: string };
};

const keys = { git: ["git"] as const, setup: ["git", "setup"] as const, repos: ["git", "repos"] as const };

export function useGit() {
  return useQuery({ queryKey: keys.git, queryFn: ({ signal }) => api.get<GitOverview>("/git", signal) });
}

/** Saves the connections and the rules together; the server checks them and answers with the new overview. */
export function useSaveGitConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cfg: GitConfig) => api.put<GitOverview>("/git/config", cfg),
    onSuccess: (overview) => {
      qc.setQueryData(keys.git, overview);
      void qc.invalidateQueries({ queryKey: keys.repos });
      // What an address matched may have changed with the rules.
      void qc.invalidateQueries({ queryKey: ["git", "match"] });
    },
  });
}

/** Asks GitHub, as the connection's account, who it is and what its token may do. */
export function useCheckConnection() {
  return useMutation({ mutationFn: (id: string) => api.post<GitCheck>(`/git/connections/${encodeURIComponent(id)}/check`) });
}

/** Which connection a repository address would use ("" while there is nothing to ask about). */
export function useMatch(remote: string) {
  return useQuery({
    queryKey: ["git", "match", remote],
    queryFn: ({ signal }) => api.get<{ matched: boolean; connection?: string }>(`/git/match?remote=${encodeURIComponent(remote)}`, signal),
    enabled: remote.trim() !== "",
    retry: false,
  });
}

export function useGitSetup() {
  return useQuery({ queryKey: keys.setup, queryFn: ({ signal }) => api.get<GitSetup>("/git/setup", signal) });
}

/** Registers (or takes out) devdeck as git's credential helper. Always sent with the confirmation. */
export function useChangeSetup(action: "apply" | "undo") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<GitSetup>(`/git/setup/${action}`, { confirm: true }),
    onSuccess: (state) => qc.setQueryData(keys.setup, state),
  });
}

export function useGitRepos() {
  return useQuery({ queryKey: keys.repos, queryFn: ({ signal }) => api.get<GitRepo[]>("/git/repos", signal) });
}

/** Runs fetch, pull, push or clone in one repository. The server wants the confirmation for everything but fetch, so it is sent with them. */
export function useRepoOp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: { workspace: string; repo: string; op: RepoOpName }) =>
      api.post<{ output: string; repo: GitRepo }>("/git/repos/op", { ...r, confirm: r.op !== "fetch" }),
    onSuccess: ({ repo }) => {
      qc.setQueryData<GitRepo[]>(keys.repos, (rows) => rows?.map((x) => (x.workspace === repo.workspace && x.repo === repo.repo ? repo : x)));
    },
  });
}

/** Writes the connection's name and email into one repository's own git config. */
export function useFixIdentity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: { workspace: string; repo: string }) => api.post<GitRepo>("/git/repos/identity", r),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.repos }),
  });
}

/** A connection id from an account name: lowercase letters, digits and dashes, starting with a letter. */
export function idFromLogin(login: string): string {
  const slug = login
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return "account";
  return (/^[a-z]/.test(slug) ? slug : `a-${slug}`).slice(0, 40).replace(/-+$/, "");
}

/** What a rule's pattern covers, in words. */
export function reach(match: string): string {
  const parts = match.split("/");
  if (parts.length === 2 && parts[1] === "*") return "Every repository on " + parts[0];
  if (parts.length === 3 && parts[2] === "*") return `Every repository of ${parts[1]}`;
  if (parts.length === 3) return "One repository";
  return "";
}

/**
 * ValidMatch in internal/gitx/remote.go, less "host/owner": the server takes that, but it matches no
 * repository (see Rule.specificity).
 */
export function validMatch(match: string): boolean {
  if (!/^[A-Za-z0-9.-]+(?:\/[A-Za-z0-9_.-]+(?:\/(?:\*|[A-Za-z0-9_.-]+))?|\/\*)?$/.test(match)) return false;
  const parts = match.split("/");
  return parts.length === 3 ? parts[1] !== "*" : parts[1] === "*";
}
