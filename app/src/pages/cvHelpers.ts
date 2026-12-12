import type { CvFactType, CvItem } from "../api";

export const DEFAULT_CV_SECTION_ORDER: CvFactType[] = [
  "positions",
  "education",
  "skills",
  "languages",
  "projects",
  "certificates",
  "achievements",
];

const SECTION_FACT_TYPES: CvFactType[] = DEFAULT_CV_SECTION_ORDER;

export function parseSectionOrder(sectionOrderJson: string): CvFactType[] {
  try {
    const parsed = JSON.parse(sectionOrderJson) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_CV_SECTION_ORDER];
    const filtered = parsed.filter(
      (entry): entry is CvFactType =>
        typeof entry === "string" &&
        SECTION_FACT_TYPES.includes(entry as CvFactType),
    );
    return filtered.length > 0 ? filtered : [...DEFAULT_CV_SECTION_ORDER];
  } catch {
    return [...DEFAULT_CV_SECTION_ORDER];
  }
}

export function itemsForSection(
  items: CvItem[],
  factType: CvFactType,
): CvItem[] {
  return items
    .filter((item) => item.fact_type === factType)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export interface SortOrderUpdate {
  id: string;
  sort_order: number;
}

/** Swap sort_order with the adjacent item in the same ordered list; null if no move. */
export function computeSortReorder(
  ordered: Array<{ id: string; sort_order: number }>,
  itemId: string,
  direction: "up" | "down",
): SortOrderUpdate[] | null {
  const index = ordered.findIndex((item) => item.id === itemId);
  if (index < 0) return null;
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= ordered.length) return null;
  const current = ordered[index];
  const neighbor = ordered[targetIndex];
  if (!current || !neighbor) return null;
  return [
    { id: current.id, sort_order: neighbor.sort_order },
    { id: neighbor.id, sort_order: current.sort_order },
  ];
}

export function hasOverrides(overridesJson: string | null): boolean {
  if (!overridesJson) return false;
  try {
    const parsed = JSON.parse(overridesJson) as Record<string, unknown>;
    return Object.keys(parsed).length > 0;
  } catch {
    return false;
  }
}

export function overrideTextFieldsForType(
  factType: CvFactType,
): Array<"description" | "text"> {
  if (factType === "achievements") return ["text"];
  if (
    factType === "positions" ||
    factType === "education" ||
    factType === "projects"
  ) {
    return ["description"];
  }
  return [];
}

export function factDisplayTitle(
  factType: CvFactType,
  data: Record<string, unknown>,
): string {
  switch (factType) {
    case "positions":
      return String(data.title ?? "—");
    case "education":
      return String(data.degree ?? data.institution ?? "—");
    case "skills":
    case "languages":
    case "certificates":
      return String(data.name ?? "—");
    case "projects":
      return String(data.name ?? "—");
    case "achievements":
      return String(data.text ?? "—");
    default:
      return "—";
  }
}
