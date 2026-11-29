import { useQuery } from "@tanstack/react-query";

import { api } from "./api";

/** Bytes used out of a total. */
export type Space = { used: number; total: number };

export type MachineUsage = {
  cpu_percent: number;
  cpu_threads: number;
  memory: Space;
  disks: (Space & { mount: string })[];
};

/** Container and disk sizes come in Docker's own words ("1.2GiB"). */
export type DockerUsage = {
  state: "on" | "off" | "missing";
  /** The WSL virtual machine's memory, in bytes (Windows only). */
  vm_bytes?: number;
  containers: { name: string; cpu: string; memory: string }[];
  disk: { type: string; size: string; reclaimable: string; count: string }[];
  disk_error?: string;
};

/** How far back the CPU and memory graphs go. */
export const HISTORY_SECONDS = 180;

/** One reading kept for the graphs: when, and the CPU and memory shares. */
export type Sample = { at: number; cpu: number; memory: number };

/** The history with a new reading, without those older than the graphs show. */
export const addSample = (history: Sample[], s: Sample) => [...history.filter((h) => s.at - h.at <= HISTORY_SECONDS * 1000), s];

/**
 * The machine's usage, read every few seconds. The history lives with the cached answer, so it
 * is only what this window has seen: it starts empty, and nothing is recorded while Overview is
 * closed.
 */
export function useMachineUsage() {
  return useQuery({
    queryKey: ["system", "usage"],
    queryFn: async ({ client, queryKey, signal }) => {
      const m = await api.get<MachineUsage>("/system/usage", signal);
      const before = client.getQueryData<MachineUsage & { history: Sample[] }>(queryKey)?.history ?? [];
      return { ...m, history: addSample(before, { at: Date.now(), cpu: Math.round(m.cpu_percent), memory: percentOf(m.memory) }) };
    },
    refetchInterval: 3_000,
  });
}

const UNITS: Record<string, number> = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };

/** Docker's written size ("48.2MiB") as bytes, for the bars; 0 when it can't be told. */
export function dockerBytes(text: string): number {
  const m = /^([\d.]+)\s*([A-Za-z]+)$/.exec(text.trim());
  return m ? Number(m[1]) * (UNITS[m[2]] ?? 0) || 0 : 0;
}

/** Slower than the machine's: asking Docker for its disk use can take seconds. */
export function useDockerUsage() {
  return useQuery({ queryKey: ["system", "docker"], queryFn: ({ signal }) => api.get<DockerUsage>("/system/docker", signal), refetchInterval: 15_000 });
}

/** Bytes counted in 1024s, as Task Manager and Explorer do: "15.4 GB". */
export function gigabytes(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return `${gb >= 100 ? Math.round(gb) : gb.toFixed(1)} GB`;
}

export const percentOf = ({ used, total }: Space) => (total > 0 ? Math.round((used / total) * 100) : 0);
