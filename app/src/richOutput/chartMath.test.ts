import { describe, expect, test } from "vitest";
import {
  buildLinearScale,
  computeTicks,
  pieSliceAngles,
  sanitizeChartValue,
} from "./chartMath";

describe("chartMath", () => {
  test("sanitizeChartValue handles non-finite", () => {
    expect(sanitizeChartValue(Number.NaN)).toBe(0);
    expect(sanitizeChartValue(Number.POSITIVE_INFINITY)).toBe(0);
    expect(sanitizeChartValue(-42)).toBe(-42);
  });

  test("buildLinearScale includes zero by default", () => {
    const scale = buildLinearScale([5, 10]);
    expect(scale.min).toBe(0);
    expect(scale.max).toBeGreaterThanOrEqual(10);
    const y = scale.toY(5, 100, 10);
    expect(y).toBeGreaterThan(10);
    expect(y).toBeLessThan(90);
  });

  test("computeTicks", () => {
    const ticks = computeTicks(0, 10, 4);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBe(10);
  });

  test("pieSliceAngles handles zero total and negatives", () => {
    const a = pieSliceAngles([0, 0, 0]);
    expect(a).toHaveLength(3);
    const b = pieSliceAngles([-5, 10]);
    expect((b[0]?.end ?? 0) - (b[0]?.start ?? 0)).toBeGreaterThanOrEqual(0);
  });
});
