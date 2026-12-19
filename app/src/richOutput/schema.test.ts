import { describe, expect, test } from "vitest";
import { hasDataRef, schemaLimits, validateBlock } from "./schema";

const xss = "<script>alert(1)</script>";
const imgXss = '<img onerror="alert(1)">';

describe("validateBlock", () => {
  test("accepts valid table", () => {
    const block = validateBlock({
      type: "table",
      columns: ["A", "B"],
      rows: [
        [1, "x"],
        [null, true],
      ],
    });
    expect(block).not.toBe(false);
    if (block !== false) {
      expect(block.type).toBe("table");
      expect(hasDataRef(block)).toBe(false);
    }
  });

  test("rejects row length mismatch", () => {
    expect(
      validateBlock({
        type: "table",
        columns: ["A"],
        rows: [["a", "b"]],
      }),
    ).toBe(false);
  });

  test("rejects unknown type", () => {
    expect(validateBlock({ type: "widget" })).toBe(false);
  });

  test("chart validates series length and pie negatives", () => {
    expect(
      validateBlock({
        type: "chart",
        kind: "bar",
        labels: ["L"],
        series: [{ name: "S", values: [1, 2] }],
      }),
    ).toBe(false);
    expect(
      validateBlock({
        type: "chart",
        kind: "pie",
        labels: ["L"],
        series: [{ name: "S", values: [-1] }],
      }),
    ).toBe(false);
    const ok = validateBlock({
      type: "chart",
      kind: "line",
      labels: ["L"],
      series: [{ name: "S", values: [3] }],
      data_ref: "apps.by_status",
    });
    expect(ok).not.toBe(false);
    if (ok !== false) expect(hasDataRef(ok)).toBe(true);
  });

  test("stats timeline checklist callout compare evidence actions", () => {
    expect(
      validateBlock({
        type: "stats",
        items: [{ label: "K", value: 9, hint: xss }],
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "timeline",
        items: [{ when: "2020", title: imgXss }],
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "checklist",
        items: [{ text: "t", done: true }],
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "callout",
        tone: "info",
        text: xss,
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "compare",
        before: "a",
        after: "b",
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "evidence",
        items: [{ id: "f1", label: "Fact" }],
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "actions",
        items: [{ label: "Go", page: "cvs" }],
      }),
    ).not.toBe(false);
    expect(
      validateBlock({
        type: "actions",
        items: [{ label: "Go", page: "home" }],
      }),
    ).toBe(false);
  });

  test("rejects over-limit table rows", () => {
    const rows = Array.from({ length: schemaLimits.MAX_TABLE_ROWS + 1 }, () => [
      "x",
    ]);
    expect(
      validateBlock({
        type: "table",
        columns: ["A"],
        rows,
      }),
    ).toBe(false);
  });

  test("malformed input never throws", () => {
    for (const v of [null, 1, "", [], xss]) {
      expect(() => validateBlock(v)).not.toThrow();
    }
  });
});
