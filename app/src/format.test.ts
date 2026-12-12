import { describe, expect, test } from "vitest";
import {
  formatHijriAndGregorian,
  formatNumber,
  formatPercent,
  formatYearMonth,
  greeting,
  yearOf,
} from "./format";

describe("formatNumber", () => {
  test("uses Eastern Arabic digits by default in Arabic", () => {
    expect(formatNumber(1234, "ar")).toMatch(/[٠-٩]/);
    expect(formatNumber(42, "ar")).toBe("٤٢");
  });

  test("supports westernDigits option in Arabic", () => {
    expect(formatNumber(42, "ar", { westernDigits: true })).toBe("42");
    expect(
      formatNumber(2026, "ar", { westernDigits: true, useGrouping: false }),
    ).toBe("2026");
  });

  test("uses Western digits in English", () => {
    expect(formatNumber(42, "en")).toBe("42");
    expect(formatNumber(1234, "en")).toBe("1,234");
  });
});

describe("formatPercent", () => {
  test("formats percent in Arabic and English", () => {
    const ar = formatPercent(82, "ar");
    expect(ar).toMatch(/٨٢/);
    expect(formatPercent(82, "en")).toBe("82%");
  });
});

describe("formatHijriAndGregorian", () => {
  test("returns Hijri and Gregorian parts separated by middot", () => {
    const date = new Date(2026, 11, 12, 10, 0, 0);
    const ar = formatHijriAndGregorian(date, "ar");
    const en = formatHijriAndGregorian(date, "en");

    expect(ar).toContain("·");
    expect(ar).toMatch(/[٠-٩]/);
    expect(en).toContain("·");
    expect(en).toMatch(/2026/);
    expect(en).toMatch(/1448/);
  });
});

describe("greeting", () => {
  test("greets by local hour before and after noon", () => {
    const morning = new Date(2026, 11, 12, 9, 30, 0);
    const evening = new Date(2026, 11, 12, 18, 0, 0);
    const midnight = new Date(2026, 11, 12, 0, 0, 0);
    const noon = new Date(2026, 11, 12, 12, 0, 0);

    expect(greeting(morning, "ar")).toBe("صباح الخير");
    expect(greeting(midnight, "ar")).toBe("صباح الخير");
    expect(greeting(evening, "ar")).toBe("مساء الخير");
    expect(greeting(noon, "ar")).toBe("مساء الخير");

    expect(greeting(morning, "en")).toBe("Good morning");
    expect(greeting(evening, "en")).toBe("Good evening");
  });
});

describe("yearOf and formatYearMonth", () => {
  test("extracts year without grouping separators", () => {
    expect(yearOf("2021-03", "en")).toBe("2021");
    expect(yearOf("2021-03", "ar")).toBe("٢٠٢١");
    expect(yearOf("2021-03", "ar", { westernDigits: true })).toBe("2021");
    expect(yearOf("", "en")).toBe("");
    expect(yearOf(null, "ar")).toBe("");
  });

  test("formats Gregorian month and year", () => {
    const en = formatYearMonth("2021-03-15", "en");
    const ar = formatYearMonth("2021-03-15", "ar");
    expect(en).toMatch(/2021/);
    expect(ar).toMatch(/٢٠٢١/);
  });
});
