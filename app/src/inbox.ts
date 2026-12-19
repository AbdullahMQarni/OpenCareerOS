import type {
  FactStatus,
  InboxItem,
  InboxKind,
  KbEntity,
  KbFactMeta,
} from "./api";
import type { PageId } from "./components/AppLayout";

export function rowIsDraft(status?: FactStatus | string): boolean {
  return status === "draft";
}

const KIND_ENTITY: Record<InboxKind, KbEntity> = {
  position: "positions",
  achievement: "achievements",
  skill: "skills",
  project: "projects",
  education: "education",
  certificate: "certificates",
  language: "languages",
};

export function inboxKindToKbEntity(kind: InboxKind): KbEntity {
  return KIND_ENTITY[kind];
}

export function kbEntityToInboxKind(entity: KbEntity): InboxKind | null {
  const entry = Object.entries(KIND_ENTITY).find(([, e]) => e === entity);
  return entry ? (entry[0] as InboxKind) : null;
}

export type InboxGroup = { kind: InboxKind; items: InboxItem[] };

/** Stable section order for the inbox screen. */
export const INBOX_KIND_ORDER: InboxKind[] = [
  "position",
  "achievement",
  "skill",
  "project",
  "education",
  "certificate",
  "language",
];

export function groupInboxItems(items: InboxItem[]): InboxGroup[] {
  const byKind = new Map<InboxKind, InboxItem[]>();
  for (const item of items) {
    const list = byKind.get(item.kind) ?? [];
    list.push(item);
    byKind.set(item.kind, list);
  }
  return INBOX_KIND_ORDER.filter(
    (kind) => (byKind.get(kind)?.length ?? 0) > 0,
  ).map((kind) => ({
    kind,
    items: byKind.get(kind) ?? [],
  }));
}

export function inboxCount(items: InboxItem[]): number {
  return items.length;
}

export function formatInboxProvenance(
  source: string,
  sourceDetail: string | null,
): string {
  const detail = sourceDetail?.trim();
  if (detail) return `${source} · ${detail}`;
  return source;
}

export interface InboxEditTarget {
  kind: InboxKind;
  id: string;
}

export function inboxEditPage(kind: InboxKind): PageId {
  return kind === "position" || kind === "achievement"
    ? "experience"
    : "knowledge";
}

export type KbTabForFocus =
  "skills" | "education" | "projects" | "certificates" | "languages";

export function inboxKindToKnowledgeTab(kind: InboxKind): KbTabForFocus | null {
  switch (kind) {
    case "skill":
      return "skills";
    case "education":
      return "education";
    case "project":
      return "projects";
    case "certificate":
      return "certificates";
    case "language":
      return "languages";
    default:
      return null;
  }
}

/** Map claim / evidence kind strings to inbox kinds when possible. */
export function normalizeFactKind(kind: string): InboxKind | null {
  if (kind in KIND_ENTITY) return kind as InboxKind;
  const fromEntity = kbEntityToInboxKind(kind as KbEntity);
  if (fromEntity) return fromEntity;
  const singular = kind.endsWith("s") ? kind.slice(0, -1) : kind;
  if (singular in KIND_ENTITY) return singular as InboxKind;
  return null;
}

export function draftBadgeVisible(row: Pick<KbFactMeta, "status">): boolean {
  return rowIsDraft(row.status);
}

export function draftRecordTag(
  row: Pick<KbFactMeta, "status">,
  label: string,
): { label: string; variant: "neutral" } | null {
  return draftBadgeVisible(row) ? { label, variant: "neutral" } : null;
}
