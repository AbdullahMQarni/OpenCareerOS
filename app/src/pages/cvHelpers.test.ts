import { describe, expect, test } from "vitest";
import type { CvItem } from "../api";
import { DEFAULT_CV_LAYOUT } from "../api";
import {
  clampLayout,
  computeSortReorder,
  itemsForSection,
  parseLayout,
  parseSectionOrder,
} from "./cvHelpers";

describe("parseSectionOrder", () => {
  test("parses valid JSON array", () => {
    expect(parseSectionOrder('["skills","positions"]')).toEqual([
      "skills",
      "positions",
    ]);
  });

  test("falls back when JSON is invalid or empty", () => {
    expect(parseSectionOrder("not-json").length).toBeGreaterThan(0);
    expect(parseSectionOrder("[]").length).toBeGreaterThan(0);
  });
});

describe("itemsForSection", () => {
  test("filters and sorts by sort_order", () => {
    const items = [
      {
        id: "b",
        fact_type: "skills",
        sort_order: 2,
      },
      {
        id: "a",
        fact_type: "skills",
        sort_order: 1,
      },
      {
        id: "c",
        fact_type: "positions",
        sort_order: 0,
      },
    ] as CvItem[];
    const skills = itemsForSection(items, "skills");
    expect(skills.map((i) => i.id)).toEqual(["a", "b"]);
  });
});

describe("parseLayout", () => {
  test("empty object uses defaults", () => {
    expect(parseLayout("{}")).toEqual(DEFAULT_CV_LAYOUT);
  });

  test("invalid JSON uses defaults", () => {
    expect(parseLayout("not-json")).toEqual(DEFAULT_CV_LAYOUT);
  });

  test("merges partial values and ignores unknown keys", () => {
    const layout = parseLayout(
      '{"font_size_pt": 11, "extra": true, "margin_mm": 999}',
    );
    expect(layout.font_size_pt).toBe(11);
    expect(layout.margin_mm).toBe(25);
    expect(layout.line_height).toBe(DEFAULT_CV_LAYOUT.line_height);
  });

  test("clamps below minimum", () => {
    expect(parseLayout('{"font_size_pt": 1}').font_size_pt).toBe(9);
  });
});

describe("clampLayout", () => {
  test("snaps line height to step", () => {
    const layout = clampLayout({ line_height: 1.333 });
    expect(layout.line_height).toBeCloseTo(1.35, 2);
  });
});

describe("computeSortReorder", () => {
  const ordered = [
    { id: "1", sort_order: 0 },
    { id: "2", sort_order: 1 },
    { id: "3", sort_order: 2 },
  ];

  test("swaps with neighbor down", () => {
    expect(computeSortReorder(ordered, "2", "down")).toEqual([
      { id: "2", sort_order: 2 },
      { id: "3", sort_order: 1 },
    ]);
  });

  test("returns null at boundaries", () => {
    expect(computeSortReorder(ordered, "1", "up")).toBeNull();
    expect(computeSortReorder(ordered, "3", "down")).toBeNull();
  });
});
