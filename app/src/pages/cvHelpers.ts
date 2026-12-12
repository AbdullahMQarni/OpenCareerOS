import {
  CV_LAYOUT_LIMITS,
  type CvFactType,
  type CvItem,
  type CvLayout,
  DEFAULT_CV_LAYOUT,
} from "../api";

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

function snapToStep(
  value: number,
  min: number,
  max: number,
  step: number,
): number {
  const clamped = Math.min(max, Math.max(min, value));
  const steps = Math.round((clamped - min) / step);
  const snapped = min + steps * step;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(10))));
}

export function clampLayout(partial: Partial<CvLayout>): CvLayout {
  const merged = { ...DEFAULT_CV_LAYOUT, ...partial };
  return {
    font_size_pt: snapToStep(
      merged.font_size_pt,
      CV_LAYOUT_LIMITS.font_size_pt.min,
      CV_LAYOUT_LIMITS.font_size_pt.max,
      CV_LAYOUT_LIMITS.font_size_pt.step,
    ),
    line_height: snapToStep(
      merged.line_height,
      CV_LAYOUT_LIMITS.line_height.min,
      CV_LAYOUT_LIMITS.line_height.max,
      CV_LAYOUT_LIMITS.line_height.step,
    ),
    margin_mm: snapToStep(
      merged.margin_mm,
      CV_LAYOUT_LIMITS.margin_mm.min,
      CV_LAYOUT_LIMITS.margin_mm.max,
      CV_LAYOUT_LIMITS.margin_mm.step,
    ),
    section_gap_pt: snapToStep(
      merged.section_gap_pt,
      CV_LAYOUT_LIMITS.section_gap_pt.min,
      CV_LAYOUT_LIMITS.section_gap_pt.max,
      CV_LAYOUT_LIMITS.section_gap_pt.step,
    ),
    entry_gap_pt: snapToStep(
      merged.entry_gap_pt,
      CV_LAYOUT_LIMITS.entry_gap_pt.min,
      CV_LAYOUT_LIMITS.entry_gap_pt.max,
      CV_LAYOUT_LIMITS.entry_gap_pt.step,
    ),
    header_align:
      merged.header_align === "center"
        ? "center"
        : DEFAULT_CV_LAYOUT.header_align,
    paper: merged.paper === "us-letter" ? "us-letter" : DEFAULT_CV_LAYOUT.paper,
  };
}

export function parseLayout(layoutJson: string): CvLayout {
  let raw: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(layoutJson) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      raw = parsed as Record<string, unknown>;
    }
  } catch {
    return { ...DEFAULT_CV_LAYOUT };
  }

  const partial: Partial<CvLayout> = {};
  if (typeof raw.font_size_pt === "number") {
    partial.font_size_pt = raw.font_size_pt;
  }
  if (typeof raw.line_height === "number") {
    partial.line_height = raw.line_height;
  }
  if (typeof raw.margin_mm === "number") {
    partial.margin_mm = raw.margin_mm;
  }
  if (typeof raw.section_gap_pt === "number") {
    partial.section_gap_pt = raw.section_gap_pt;
  }
  if (typeof raw.entry_gap_pt === "number") {
    partial.entry_gap_pt = raw.entry_gap_pt;
  }
  if (raw.header_align === "start" || raw.header_align === "center") {
    partial.header_align = raw.header_align;
  }
  if (raw.paper === "a4" || raw.paper === "us-letter") {
    partial.paper = raw.paper;
  }

  return clampLayout(partial);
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
