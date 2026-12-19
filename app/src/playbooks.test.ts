import { describe, expect, test } from "vitest";
import type { PlaybookInfo } from "./api";
import { groupPlaybooksBySource, playbookNeedsDecision } from "./playbooks";

function pb(
  partial: Partial<PlaybookInfo> & Pick<PlaybookInfo, "name" | "source">,
): PlaybookInfo {
  return {
    description: "",
    tools: [],
    ...partial,
  };
}

describe("groupPlaybooksBySource", () => {
  test("orders bundled, user, proposed", () => {
    const playbooks: PlaybookInfo[] = [
      pb({ name: "p", source: "proposed" }),
      pb({ name: "b", source: "bundled" }),
      pb({ name: "u", source: "user" }),
    ];
    const groups = groupPlaybooksBySource(playbooks);
    expect(groups.map((g) => g.source)).toEqual([
      "bundled",
      "user",
      "proposed",
    ]);
  });

  test("omits empty source sections", () => {
    const groups = groupPlaybooksBySource([
      pb({ name: "only", source: "bundled" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.source).toBe("bundled");
  });
});

describe("playbookNeedsDecision", () => {
  test("only proposed skills need approve/reject", () => {
    expect(playbookNeedsDecision("proposed")).toBe(true);
    expect(playbookNeedsDecision("bundled")).toBe(false);
    expect(playbookNeedsDecision("user")).toBe(false);
  });
});
