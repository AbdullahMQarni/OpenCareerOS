import { describe, expect, test } from "vitest";
import type { MemoryEntry } from "./api";
import {
  groupMemoryByKind,
  MEMORY_ENTRY_MAX_CHARS,
  MEMORY_KIND_CHAR_CAP,
  memoryKindCharTotal,
  memoryTextValid,
} from "./memory";

function entry(
  partial: Partial<MemoryEntry> & Pick<MemoryEntry, "id" | "kind" | "text">,
): MemoryEntry {
  return {
    status: "active",
    source: "user",
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    ...partial,
  };
}

describe("memoryTextValid", () => {
  test("requires non-empty trimmed text within cap", () => {
    expect(memoryTextValid("hello")).toBe(true);
    expect(memoryTextValid("   ")).toBe(false);
    expect(memoryTextValid("x".repeat(MEMORY_ENTRY_MAX_CHARS))).toBe(true);
    expect(memoryTextValid("x".repeat(MEMORY_ENTRY_MAX_CHARS + 1))).toBe(false);
  });
});

describe("groupMemoryByKind", () => {
  test("groups active entries and sums chars", () => {
    const entries: MemoryEntry[] = [
      entry({ id: "1", kind: "user_profile", text: "Abd" }),
      entry({ id: "2", kind: "agent_note", text: "Note" }),
      entry({
        id: "3",
        kind: "user_profile",
        text: "draft",
        status: "proposed",
      }),
    ];
    const groups = groupMemoryByKind(entries);
    expect(groups[0]?.items).toHaveLength(1);
    expect(groups[0]?.charTotal).toBe(3);
    expect(groups[1]?.items[0]?.text).toBe("Note");
  });

  test("kind char total respects cap constant", () => {
    expect(MEMORY_KIND_CHAR_CAP).toBeGreaterThan(MEMORY_ENTRY_MAX_CHARS);
    const entries: MemoryEntry[] = [
      entry({ id: "a", kind: "user_profile", text: "abc" }),
      entry({ id: "b", kind: "user_profile", text: "de" }),
    ];
    expect(memoryKindCharTotal(entries, "user_profile")).toBe(5);
  });
});
