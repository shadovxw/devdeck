import { ApiError } from "./api";
import type { DoctorCheck } from "./types";

/** The checks that stopped a start: a refused one carries the Doctor report. Empty for any other error. */
export function failedChecks(error: unknown): DoctorCheck[] {
  if (!(error instanceof ApiError)) return [];
  const checks = (error.data as { report?: { checks?: unknown } } | undefined)?.report?.checks;
  return Array.isArray(checks) ? (checks as DoctorCheck[]).filter((c) => c.status === "fail") : [];
}
