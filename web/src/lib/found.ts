import { yamlValue } from "./new-project";
import type { FoundRepo, FoundService } from "./types";

/** The run mode a new project starts with. */
export const RUN_MODE = "dev";

/** A suggested service as the form edits it. */
export type ServiceRow = Omit<FoundService, "port"> & {
  on: boolean;
  /** As typed; "" when it isn't known, or there is none. */
  port: string;
  /** The last real port, kept while the box is empty or half typed, so the command can still follow. */
  last?: string;
  /** Why it starts unticked. */
  why?: string;
};

/** A database, queue or other service of a compose file. */
export type ComposeRow = { repo: string; file: string; name: string; on: boolean };

export type Rows = { services: ServiceRow[]; compose: ComposeRow[] };

const FIRST_OWN = "the command"; // detect's word for a port that its own command sets

/** A run mode's name that isn't taken: dev, then dev-2. */
export function freeName(taken: string[]): string {
  let name = RUN_MODE;
  for (let n = 2; taken.includes(name); n++) name = `${RUN_MODE}-${n}`;
  return name;
}

/** Whether a typed port is one: empty, or 1 to 65535. */
export function portOk(port: string): boolean {
  return port === "" || (/^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535);
}

/** The row with another port. A command that names the old one ("runserver 8000") follows it. */
export function withPort<T extends Pick<ServiceRow, "cmd" | "port" | "last">>(row: T, port: string): T {
  const last = row.port !== "" && portOk(row.port) ? row.port : row.last;
  if (port === "" || !portOk(port)) return { ...row, port, last };
  const words = row.cmd.split(" ");
  const at = last ? words.lastIndexOf(last) : -1;
  if (at >= 0) words[at] = port;
  return { ...row, port, last: port, cmd: words.join(" ") };
}

/**
 * The form's rows from what the scan found, made so they can run together: ids are unique across
 * the repos, and of two services on one port the later one moves up when devdeck picked its port,
 * and otherwise starts unticked and says why.
 */
export function rowsOf(found: FoundRepo[]): Rows {
  const ids = new Set<string>();
  const ports = new Map<string, string>();
  const services: ServiceRow[] = [];
  for (const s of found.flatMap((f) => f.services)) {
    let id = s.id;
    for (let n = 2; ids.has(id); n++) id = `${s.id.slice(0, 37)}-${n}`;
    ids.add(id);
    let row: ServiceRow = { ...s, id, on: true, port: s.port ? String(s.port) : "" };
    if (row.from.port === FIRST_OWN) {
      while (ports.has(row.port)) row = withPort(row, String(Number(row.port) + 1));
    }
    const other = ports.get(row.port);
    if (other) row = { ...row, on: false, why: `${other} uses port ${row.port} too` };
    else if (row.port) ports.set(row.port, id);
    services.push(row);
  }
  const compose = found.flatMap((f) =>
    f.compose.flatMap((c) => [
      ...(c.services ?? []).map((name) => ({ repo: c.repo, file: c.file, name, on: true })),
      ...c.left_out.map((name) => ({ repo: c.repo, file: c.file, name, on: false })),
    ]),
  );
  return { services, compose };
}

/** How many services the ticked rows of these repos start, containers included. */
export function countOn(rows: Rows, repos: ReadonlySet<string>): number {
  return [...rows.services, ...rows.compose].filter((r) => r.on && repos.has(r.repo)).length;
}

/**
 * The run mode's file (stacks/<name>.yaml) from the ticked rows of the ticked repos; "" when there are
 * none. The ready check is on localhost, not 127.0.0.1: some dev servers listen on ::1 alone.
 */
export function stackYaml(rows: Rows, repos: ReadonlySet<string>, name = RUN_MODE): string {
  const services = rows.services.filter((s) => s.on && repos.has(s.repo));
  const files = new Map<string, ComposeRow[]>();
  for (const c of rows.compose.filter((c) => c.on && repos.has(c.repo))) {
    const key = `${c.repo}/${c.file}`;
    files.set(key, [...(files.get(key) ?? []), c]);
  }
  if (services.length === 0 && files.size === 0) return "";

  const lines = ["# Made by devdeck from what it found in the repos. Edit freely.", "version: 1", `name: ${yamlValue(name)}`];
  if (files.size > 0) {
    lines.push("compose:");
    for (const list of files.values()) {
      lines.push(`  - repo: ${yamlValue(list[0].repo)}`, `    file: ${yamlValue(list[0].file)}`, "    services:", ...list.map((c) => `      - ${yamlValue(c.name)}`));
    }
  }
  if (services.length > 0) lines.push("services:");
  for (const s of services) {
    lines.push(`  - id: ${yamlValue(s.id)}`, `    repo: ${yamlValue(s.repo)}`, `    kind: ${s.kind}`);
    if (s.dir) lines.push(`    dir: ${yamlValue(s.dir)}`);
    lines.push(`    cmd: ${yamlValue(s.cmd.trim())}`);
    if (s.port) lines.push(`    port: ${Number(s.port)}`);
    if (s.env_file) lines.push(`    env_file: ${yamlValue(s.env_file)}`);
    if (s.port) lines.push("    ready:", `      tcp: ${yamlValue(`localhost:${Number(s.port)}`)}`);
  }
  return lines.join("\n") + "\n";
}

/** Whether every ticked row can be saved: it has a command, and a port that is one or none. */
export function rowsOk(rows: Rows, repos: ReadonlySet<string>): boolean {
  return rows.services.every((s) => !s.on || !repos.has(s.repo) || (s.cmd.trim() !== "" && portOk(s.port)));
}
