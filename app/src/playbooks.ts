import type { PlaybookInfo, PlaybookSource } from "./api";

export const PLAYBOOK_SOURCE_ORDER: PlaybookSource[] = [
  "bundled",
  "user",
  "proposed",
];

export interface PlaybookSourceGroup {
  source: PlaybookSource;
  items: PlaybookInfo[];
}

export function groupPlaybooksBySource(
  playbooks: PlaybookInfo[],
): PlaybookSourceGroup[] {
  return PLAYBOOK_SOURCE_ORDER.map((source) => ({
    source,
    items: playbooks.filter((p) => p.source === source),
  })).filter((g) => g.items.length > 0);
}

export function playbookNeedsDecision(source: PlaybookSource): boolean {
  return source === "proposed";
}
