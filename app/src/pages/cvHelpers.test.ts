import { describe, expect, test } from "vitest";
import type { CvItem } from "../api";
import {
  computeSortReorder,
  itemsForSection,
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
