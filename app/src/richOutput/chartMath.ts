export const CHART_PALETTE = [
  "var(--ocos-saffron)",
  "var(--ocos-sage-tint-text)",
  "var(--ocos-saffron-ink)",
  "var(--ocos-danger)",
  "var(--ocos-ink-raised)",
  "var(--ocos-text-muted)",
] as const;

export const LINE_DASH_PATTERNS = [
  "",
  "6 4",
  "2 4",
  "10 4 2 4",
  "14 4",
  "4 2",
] as const;

/** Finite number for plotting; NaN/±Infinity become 0 for display math. */
export function sanitizeChartValue(v: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  return v;
}

export interface LinearScale {
  min: number;
  max: number;
  toY(value: number, height: number, padding: number): number;
}

export function buildLinearScale(
  values: number[],
  options?: { includeZero?: boolean },
): LinearScale {
  const includeZero = options?.includeZero ?? true;
  const clean = values.map(sanitizeChartValue);
  let min = clean.length ? Math.min(...clean) : 0;
  let max = clean.length ? Math.max(...clean) : 1;
  if (includeZero) {
    if (min > 0) min = 0;
    if (max < 0) max = 0;
  }
  if (min === max) {
    if (min === 0) max = 1;
    else {
      min *= 0.9;
      max *= 1.1;
    }
  }
  const span = max - min;
  return {
    min,
    max,
    toY(value: number, height: number, padding: number) {
      const v = sanitizeChartValue(value);
      const ratio = (v - min) / span;
      const inner = height - padding * 2;
      return padding + inner * (1 - ratio);
    },
  };
}

export function niceTickCount(span: number): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  if (span <= 1) return 3;
  if (span <= 10) return 5;
  return 6;
}

export function computeTicks(
  min: number,
  max: number,
  count?: number,
): number[] {
  const c = count ?? niceTickCount(max - min);
  if (!Number.isFinite(min) || !Number.isFinite(max) || c < 1) return [0];
  if (min === max) return [min];
  const step = (max - min) / c;
  const ticks: number[] = [];
  for (let i = 0; i <= c; i += 1) {
    ticks.push(min + step * i);
  }
  return ticks;
}

export function pieSliceAngles(
  values: number[],
): { start: number; end: number }[] {
  const sanitized = values.map((v) => {
    const n = sanitizeChartValue(v);
    return Math.max(n, 0);
  });
  const total = sanitized.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    const equal = (Math.PI * 2) / Math.max(sanitized.length, 1);
    return sanitized.map((_, idx) => ({
      start: idx * equal,
      end: (idx + 1) * equal,
    }));
  }
  let cursor = -Math.PI / 2;
  return sanitized.map((v) => {
    const angle = (v / total) * Math.PI * 2;
    const start = cursor;
    cursor += angle;
    return { start, end: cursor };
  });
}

export function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angle: number,
): { x: number; y: number } {
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

export function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const large = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 0 ${end.x} ${end.y} Z`;
}
