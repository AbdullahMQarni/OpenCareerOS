const MAX_STRING = 2000;
const MAX_CALLOUT_TEXT = 4000;
const MAX_TABLE_COLS = 12;
const MAX_TABLE_ROWS = 200;
const MAX_CHART_LABELS = 50;
const MAX_CHART_SERIES = 6;
const MAX_STATS = 8;
const MAX_TIMELINE = 30;
const MAX_CHECKLIST = 40;
const MAX_EVIDENCE = 30;
const MAX_ACTIONS = 6;

export const ACTION_PAGES = [
  "cvs",
  "applications",
  "knowledge",
  "experience",
  "settings",
  "assistant",
  "inbox",
] as const;

export type ActionPage = (typeof ACTION_PAGES)[number];

export type RichBlock =
  | TableBlock
  | ChartBlock
  | StatsBlock
  | TimelineBlock
  | ChecklistBlock
  | CalloutBlock
  | CompareBlock
  | EvidenceBlock
  | ActionsBlock;

export interface TableBlock {
  type: "table";
  title?: string;
  columns: string[];
  rows: (string | number | boolean | null)[][];
  data_ref?: string;
}

export interface ChartBlock {
  type: "chart";
  kind: "bar" | "line" | "pie";
  title?: string;
  labels: string[];
  series: { name: string; values: number[] }[];
  unit?: string;
  data_ref?: string;
}

export interface StatsBlock {
  type: "stats";
  items: { label: string; value: string | number; hint?: string }[];
  data_ref?: string;
}

export interface TimelineBlock {
  type: "timeline";
  items: { when: string; title: string; detail?: string }[];
}

export interface ChecklistBlock {
  type: "checklist";
  items: { text: string; done?: boolean }[];
}

export interface CalloutBlock {
  type: "callout";
  tone: "info" | "warning" | "success";
  title?: string;
  text: string;
}

export interface CompareBlock {
  type: "compare";
  title?: string;
  label_before?: string;
  label_after?: string;
  before: string;
  after: string;
}

export interface EvidenceBlock {
  type: "evidence";
  items: { id: string; label: string }[];
}

export interface ActionsBlock {
  type: "actions";
  items: { label: string; page: ActionPage }[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function reqStr(
  obj: Record<string, unknown>,
  key: string,
  max = MAX_STRING,
): string | false {
  const v = obj[key];
  if (typeof v !== "string" || v.length === 0 || v.length > max) return false;
  return v;
}

function optStr(
  obj: Record<string, unknown>,
  key: string,
  max = MAX_STRING,
): string | undefined | false {
  const v = obj[key];
  if (v === undefined) return undefined;
  if (typeof v !== "string" || v.length > max) return false;
  return v;
}

function cellValue(v: unknown): string | number | boolean | null | false {
  if (v === null) return null;
  if (typeof v === "string") {
    if (v.length > MAX_STRING) return false;
    return v;
  }
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "boolean") return v;
  return false;
}

function validateTable(obj: Record<string, unknown>): TableBlock | false {
  const columnsRaw = obj.columns;
  if (!Array.isArray(columnsRaw)) return false;
  if (columnsRaw.length < 1 || columnsRaw.length > MAX_TABLE_COLS) return false;
  const columns: string[] = [];
  for (const c of columnsRaw) {
    if (typeof c !== "string" || c.length === 0 || c.length > MAX_STRING)
      return false;
    columns.push(c);
  }
  const rowsRaw = obj.rows;
  if (!Array.isArray(rowsRaw) || rowsRaw.length > MAX_TABLE_ROWS) return false;
  const rows: (string | number | boolean | null)[][] = [];
  for (const row of rowsRaw) {
    if (!Array.isArray(row) || row.length !== columns.length) return false;
    const out: (string | number | boolean | null)[] = [];
    for (const cell of row) {
      const cv = cellValue(cell);
      if (cv === false) return false;
      out.push(cv);
    }
    rows.push(out);
  }
  const title = optStr(obj, "title");
  if (title === false) return false;
  const data_ref = optStr(obj, "data_ref");
  if (data_ref === false) return false;
  return {
    type: "table",
    ...(title !== undefined ? { title } : {}),
    columns,
    rows,
    ...(data_ref !== undefined ? { data_ref } : {}),
  };
}

function validateChart(obj: Record<string, unknown>): ChartBlock | false {
  const kind = obj.kind;
  if (kind !== "bar" && kind !== "line" && kind !== "pie") return false;
  const labelsRaw = obj.labels;
  if (!Array.isArray(labelsRaw)) return false;
  if (labelsRaw.length < 1 || labelsRaw.length > MAX_CHART_LABELS) return false;
  const labels: string[] = [];
  for (const l of labelsRaw) {
    if (typeof l !== "string" || l.length === 0 || l.length > MAX_STRING)
      return false;
    labels.push(l);
  }
  const seriesRaw = obj.series;
  if (!Array.isArray(seriesRaw) || seriesRaw.length < 1) return false;
  if (seriesRaw.length > MAX_CHART_SERIES) return false;
  const series: { name: string; values: number[] }[] = [];
  for (const s of seriesRaw) {
    if (!isRecord(s)) return false;
    const name = reqStr(s, "name");
    if (name === false) return false;
    const valuesRaw = s.values;
    if (!Array.isArray(valuesRaw) || valuesRaw.length !== labels.length)
      return false;
    const values: number[] = [];
    for (const v of valuesRaw) {
      if (typeof v !== "number" || !Number.isFinite(v)) return false;
      values.push(v);
    }
    series.push({ name, values });
  }
  if (kind === "pie") {
    const pieValues = series[0]?.values ?? [];
    for (const v of pieValues) {
      if (v < 0) return false;
    }
  }
  const title = optStr(obj, "title");
  if (title === false) return false;
  const unit = optStr(obj, "unit");
  if (unit === false) return false;
  const data_ref = optStr(obj, "data_ref");
  if (data_ref === false) return false;
  return {
    type: "chart",
    kind,
    ...(title !== undefined ? { title } : {}),
    labels,
    series,
    ...(unit !== undefined ? { unit } : {}),
    ...(data_ref !== undefined ? { data_ref } : {}),
  };
}

function validateStats(obj: Record<string, unknown>): StatsBlock | false {
  const itemsRaw = obj.items;
  if (!Array.isArray(itemsRaw) || itemsRaw.length < 1) return false;
  if (itemsRaw.length > MAX_STATS) return false;
  const items: StatsBlock["items"] = [];
  for (const it of itemsRaw) {
    if (!isRecord(it)) return false;
    const label = reqStr(it, "label");
    if (label === false) return false;
    const value = it.value;
    if (typeof value === "string") {
      if (value.length === 0 || value.length > MAX_STRING) return false;
    } else if (typeof value === "number") {
      if (!Number.isFinite(value)) return false;
    } else {
      return false;
    }
    const hint = optStr(it, "hint");
    if (hint === false) return false;
    items.push({
      label,
      value: value as string | number,
      ...(hint !== undefined ? { hint } : {}),
    });
  }
  const data_ref = optStr(obj, "data_ref");
  if (data_ref === false) return false;
  return {
    type: "stats",
    items,
    ...(data_ref !== undefined ? { data_ref } : {}),
  };
}

function validateTimeline(obj: Record<string, unknown>): TimelineBlock | false {
  const itemsRaw = obj.items;
  if (!Array.isArray(itemsRaw) || itemsRaw.length < 1) return false;
  if (itemsRaw.length > MAX_TIMELINE) return false;
  const items: TimelineBlock["items"] = [];
  for (const it of itemsRaw) {
    if (!isRecord(it)) return false;
    const when = reqStr(it, "when");
    const title = reqStr(it, "title");
    if (when === false || title === false) return false;
    const detail = optStr(it, "detail");
    if (detail === false) return false;
    items.push({
      when,
      title,
      ...(detail !== undefined ? { detail } : {}),
    });
  }
  return { type: "timeline", items };
}

function validateChecklist(
  obj: Record<string, unknown>,
): ChecklistBlock | false {
  const itemsRaw = obj.items;
  if (!Array.isArray(itemsRaw) || itemsRaw.length < 1) return false;
  if (itemsRaw.length > MAX_CHECKLIST) return false;
  const items: ChecklistBlock["items"] = [];
  for (const it of itemsRaw) {
    if (!isRecord(it)) return false;
    const text = reqStr(it, "text");
    if (text === false) return false;
    let done: boolean | undefined;
    if (it.done !== undefined) {
      if (typeof it.done !== "boolean") return false;
      done = it.done;
    }
    items.push({ text, ...(done !== undefined ? { done } : {}) });
  }
  return { type: "checklist", items };
}

function validateCallout(obj: Record<string, unknown>): CalloutBlock | false {
  const tone = obj.tone;
  if (tone !== "info" && tone !== "warning" && tone !== "success") return false;
  const text = reqStr(obj, "text", MAX_CALLOUT_TEXT);
  if (text === false) return false;
  const title = optStr(obj, "title");
  if (title === false) return false;
  return {
    type: "callout",
    tone,
    text,
    ...(title !== undefined ? { title } : {}),
  };
}

function validateCompare(obj: Record<string, unknown>): CompareBlock | false {
  const before = reqStr(obj, "before", MAX_CALLOUT_TEXT);
  const after = reqStr(obj, "after", MAX_CALLOUT_TEXT);
  if (before === false || after === false) return false;
  const title = optStr(obj, "title");
  if (title === false) return false;
  const label_before = optStr(obj, "label_before");
  if (label_before === false) return false;
  const label_after = optStr(obj, "label_after");
  if (label_after === false) return false;
  return {
    type: "compare",
    before,
    after,
    ...(title !== undefined ? { title } : {}),
    ...(label_before !== undefined ? { label_before } : {}),
    ...(label_after !== undefined ? { label_after } : {}),
  };
}

function validateEvidence(obj: Record<string, unknown>): EvidenceBlock | false {
  const itemsRaw = obj.items;
  if (!Array.isArray(itemsRaw) || itemsRaw.length < 1) return false;
  if (itemsRaw.length > MAX_EVIDENCE) return false;
  const items: EvidenceBlock["items"] = [];
  for (const it of itemsRaw) {
    if (!isRecord(it)) return false;
    const id = reqStr(it, "id");
    const label = reqStr(it, "label");
    if (id === false || label === false) return false;
    items.push({ id, label });
  }
  return { type: "evidence", items };
}

function validateActions(obj: Record<string, unknown>): ActionsBlock | false {
  const itemsRaw = obj.items;
  if (!Array.isArray(itemsRaw) || itemsRaw.length < 1) return false;
  if (itemsRaw.length > MAX_ACTIONS) return false;
  const items: ActionsBlock["items"] = [];
  for (const it of itemsRaw) {
    if (!isRecord(it)) return false;
    const label = reqStr(it, "label");
    if (label === false) return false;
    const page = it.page;
    if (
      typeof page !== "string" ||
      !(ACTION_PAGES as readonly string[]).includes(page)
    ) {
      return false;
    }
    items.push({ label, page: page as ActionPage });
  }
  return { type: "actions", items };
}

/** Validate one parsed JSON object into a block; false if invalid. */
export function validateBlock(value: unknown): RichBlock | false {
  try {
    if (!isRecord(value)) return false;
    const type = value.type;
    if (typeof type !== "string") return false;
    switch (type) {
      case "table":
        return validateTable(value);
      case "chart":
        return validateChart(value);
      case "stats":
        return validateStats(value);
      case "timeline":
        return validateTimeline(value);
      case "checklist":
        return validateChecklist(value);
      case "callout":
        return validateCallout(value);
      case "compare":
        return validateCompare(value);
      case "evidence":
        return validateEvidence(value);
      case "actions":
        return validateActions(value);
      default:
        return false;
    }
  } catch {
    return false;
  }
}

export function hasDataRef(block: RichBlock): boolean {
  if (
    block.type === "table" ||
    block.type === "chart" ||
    block.type === "stats"
  ) {
    return typeof block.data_ref === "string" && block.data_ref.length > 0;
  }
  return false;
}

export const schemaLimits = {
  MAX_STRING,
  MAX_TABLE_ROWS,
} as const;
