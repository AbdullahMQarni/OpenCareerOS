import type { Application, ApplicationStatus } from "../api";

export const APPLICATION_STATUS_ORDER: ApplicationStatus[] = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
];

export function groupApplicationsByStatus(
  applications: Application[],
): Record<ApplicationStatus, Application[]> {
  const groups = Object.fromEntries(
    APPLICATION_STATUS_ORDER.map((status) => [status, [] as Application[]]),
  ) as Record<ApplicationStatus, Application[]>;

  for (const app of applications) {
    if (groups[app.status]) {
      groups[app.status].push(app);
    }
  }

  for (const status of APPLICATION_STATUS_ORDER) {
    groups[status].sort((a, b) =>
      (b.updated_at ?? "").localeCompare(a.updated_at ?? ""),
    );
  }

  return groups;
}

export function countByStatus(
  applications: Application[],
  status: ApplicationStatus,
): number {
  return applications.filter((app) => app.status === status).length;
}

/** Pipeline still in motion: applied or interview. */
export function countActiveApplications(applications: Application[]): number {
  return applications.filter(
    (app) => app.status === "applied" || app.status === "interview",
  ).length;
}

function datePrefix(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.trim().slice(0, 10);
}

/**
 * True when next_action_on is set and strictly before today (YYYY-MM-DD).
 */
export function isNextActionOverdue(
  nextActionOn: string | null | undefined,
  todayIso: string,
): boolean {
  const due = datePrefix(nextActionOn);
  if (!due) return false;
  return due < todayIso;
}
