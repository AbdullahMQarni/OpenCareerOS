import { describe, expect, test } from "vitest";
import type { Skill } from "./api";
import {
  computeProfileCompleteness,
  extractErrorMessage,
  formatGreetingWithName,
  groupSkillsByCategory,
  isDateRangeValid,
  normalizeOptional,
  toMonthValue,
} from "./kb";

describe("computeProfileCompleteness", () => {
  test("returns 0 when profile is null and all counts are 0", () => {
    expect(
      computeProfileCompleteness({
        profile: null,
        contactsCount: 0,
        educationCount: 0,
        skillsCount: 0,
      }),
    ).toBe(0);
  });

  test("treats whitespace-only profile fields as empty", () => {
    expect(
      computeProfileCompleteness({
        profile: {
          full_name: "   ",
          headline: "",
          summary: "\n",
          location: null,
        },
        contactsCount: 0,
        educationCount: 0,
        skillsCount: 0,
      }),
    ).toBe(0);
  });

  test("returns 100 when all profile fields and sections are present", () => {
    expect(
      computeProfileCompleteness({
        profile: {
          full_name: "عبدالله",
          headline: "مهندس برمجيات",
          summary: "خبرة في تطوير الأنظمة",
          location: "الرياض",
        },
        contactsCount: 1,
        educationCount: 1,
        skillsCount: 3,
      }),
    ).toBe(100);
  });

  test("computes partial scores accurately", () => {
    expect(
      computeProfileCompleteness({
        profile: {
          full_name: "عبدالله",
          headline: null,
          summary: null,
          location: null,
        },
        contactsCount: 1,
        educationCount: 0,
        skillsCount: 1,
      }),
    ).toBe(50);
  });
});

describe("formatGreetingWithName", () => {
  const evening = new Date(2026, 11, 12, 18, 0, 0);
  const morning = new Date(2026, 11, 12, 9, 0, 0);

  test("includes name in Arabic and English when present", () => {
    expect(formatGreetingWithName(evening, "ar", "عبدالله")).toBe(
      "مساء الخير يا عبدالله",
    );
    expect(formatGreetingWithName(morning, "en", "Abdullah")).toBe(
      "Good morning, Abdullah",
    );
  });

  test("omits name when missing or blank", () => {
    expect(formatGreetingWithName(evening, "ar", null)).toBe("مساء الخير");
    expect(formatGreetingWithName(evening, "ar", "   ")).toBe("مساء الخير");
    expect(formatGreetingWithName(morning, "en", undefined)).toBe(
      "Good morning",
    );
  });
});

describe("groupSkillsByCategory", () => {
  const makeSkill = (
    id: string,
    name: string,
    category: string | null,
  ): Skill => ({
    id,
    name,
    category,
    level: null,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    deleted_at: null,
  });

  test("groups skills by category, sorts items, and puts uncategorized last", () => {
    const skills = [
      makeSkill("1", "TypeScript", "Languages"),
      makeSkill("2", "Communication", null),
      makeSkill("3", "Rust", "Languages"),
      makeSkill("4", "PostgreSQL", "Databases"),
      makeSkill("5", "Leadership", "  "),
    ];

    const groups = groupSkillsByCategory(skills, "أخرى");
    expect(groups.map((g) => g.category)).toEqual([
      "Databases",
      "Languages",
      "أخرى",
    ]);
    expect(groups[1]?.items.map((s) => s.name)).toEqual(["Rust", "TypeScript"]);
    expect(groups[2]?.items.map((s) => s.name)).toEqual([
      "Communication",
      "Leadership",
    ]);
  });
});

describe("date and text helpers", () => {
  test("isDateRangeValid checks YYYY-MM ordering", () => {
    expect(isDateRangeValid("2022-01", "2023-06")).toBe(true);
    expect(isDateRangeValid("2022-01", "2022-01")).toBe(true);
    expect(isDateRangeValid("2023-06", "2022-01")).toBe(false);
    expect(isDateRangeValid("2023-06", "")).toBe(true);
    expect(isDateRangeValid("", "2022-01")).toBe(true);
  });

  test("normalizeOptional trims and converts empty to null", () => {
    expect(normalizeOptional("  hello  ")).toBe("hello");
    expect(normalizeOptional("   ")).toBeNull();
  });

  test("toMonthValue extracts YYYY-MM", () => {
    expect(toMonthValue("2024-05-12")).toBe("2024-05");
    expect(toMonthValue("2024-05")).toBe("2024-05");
    expect(toMonthValue(null)).toBe("");
  });

  test("extractErrorMessage reads strings, Errors, and objects", () => {
    expect(extractErrorMessage("boom", "fallback")).toBe("boom");
    expect(extractErrorMessage(new Error("failed"), "fallback")).toBe("failed");
    expect(extractErrorMessage({ message: "bad" }, "fallback")).toBe("bad");
    expect(extractErrorMessage(null, "fallback")).toBe("fallback");
  });
});
