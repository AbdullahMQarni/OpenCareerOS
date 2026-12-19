import { describe, expect, test } from "vitest";
import type { InboxItem } from "./api";
import {
  formatInboxProvenance,
  groupInboxItems,
  inboxCount,
  inboxEditPage,
  inboxKindToKbEntity,
  inboxKindToKnowledgeTab,
  normalizeFactKind,
  rowIsDraft,
} from "./inbox";

describe("rowIsDraft", () => {
  test("detects draft status", () => {
    expect(rowIsDraft("draft")).toBe(true);
    expect(rowIsDraft("verified")).toBe(false);
    expect(rowIsDraft(undefined)).toBe(false);
  });
});

describe("groupInboxItems", () => {
  test("groups by kind in stable order", () => {
    const items: InboxItem[] = [
      {
        kind: "skill",
        id: "1",
        title: "Rust",
        detail: null,
        source: "agent:app",
        source_detail: null,
        created_at: "2026-01-01",
      },
      {
        kind: "position",
        id: "2",
        title: "Engineer",
        detail: null,
        source: "user",
        source_detail: null,
        created_at: "2026-01-02",
      },
    ];
    const groups = groupInboxItems(items);
    expect(groups.map((g) => g.kind)).toEqual(["position", "skill"]);
    expect(inboxCount(items)).toBe(2);
  });
});

describe("formatInboxProvenance", () => {
  test("joins source and detail", () => {
    expect(formatInboxProvenance("agent:app", "chat")).toBe("agent:app · chat");
    expect(formatInboxProvenance("user", null)).toBe("user");
  });
});

describe("routing helpers", () => {
  test("maps kinds to kb entities and pages", () => {
    expect(inboxKindToKbEntity("position")).toBe("positions");
    expect(inboxEditPage("position")).toBe("experience");
    expect(inboxEditPage("skill")).toBe("knowledge");
    expect(inboxKindToKnowledgeTab("skill")).toBe("skills");
    expect(inboxKindToKnowledgeTab("position")).toBeNull();
  });

  test("normalizes fact kind strings", () => {
    expect(normalizeFactKind("positions")).toBe("position");
    expect(normalizeFactKind("achievement")).toBe("achievement");
  });
});
