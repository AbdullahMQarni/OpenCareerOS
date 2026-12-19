import { describe, expect, test } from "vitest";
import {
  OCOS_FENCE_MARKER,
  parseRichMessage,
  segmentsToPlainText,
} from "./parse";

describe("parseRichMessage", () => {
  test("splits markdown and block", () => {
    const table = {
      type: "table",
      columns: ["Skill"],
      rows: [["Rust"]],
    };
    const text = `Intro line\n\n${OCOS_FENCE_MARKER}\n${JSON.stringify(table)}\n\`\`\`\nTail`;
    const segments = parseRichMessage(text);
    expect(segments[0]).toEqual({ kind: "markdown", text: "Intro line\n\n" });
    expect(segments[1]?.kind).toBe("block");
    expect(segments[2]).toEqual({ kind: "markdown", text: "\nTail" });
  });

  test("round trip preserves markdown and blocks", () => {
    const block = {
      type: "stats",
      items: [{ label: "Jobs", value: 3 }],
    };
    const original = `Hello\n\n${OCOS_FENCE_MARKER}\n${JSON.stringify(block)}\n\`\`\``;
    const round = segmentsToPlainText(parseRichMessage(original));
    const again = parseRichMessage(round);
    expect(again.some((s) => s.kind === "block")).toBe(true);
    expect(again.some((s) => s.kind === "markdown")).toBe(true);
  });

  test("invalid JSON renders invalid fence", () => {
    const raw = `${OCOS_FENCE_MARKER}\n{not json}\n\`\`\``;
    const segments = parseRichMessage(raw);
    expect(segments).toEqual([{ kind: "invalidBlock", rawFence: raw }]);
  });

  test("array with one invalid block", () => {
    const raw = `${OCOS_FENCE_MARKER}\n[{"type":"stats","items":[{"label":"A","value":1}]},{"type":"nope"}]\n\`\`\``;
    const segments = parseRichMessage(raw);
    expect(segments.filter((s) => s.kind === "block")).toHaveLength(1);
    expect(segments.filter((s) => s.kind === "invalidBlock")).toHaveLength(1);
  });

  test("missing closing fence stays markdown", () => {
    const text = `${OCOS_FENCE_MARKER}\n{"type":"stats","items":[{"label":"A","value":1}]}`;
    const segments = parseRichMessage(text);
    expect(segments).toHaveLength(1);
    expect(segments[0]?.kind).toBe("markdown");
  });

  test("nested backticks inside JSON string do not close fence", () => {
    const block = {
      type: "callout",
      tone: "info",
      text: "code ``` here",
    };
    const text = `x ${OCOS_FENCE_MARKER}\n${JSON.stringify(block)}\n\`\`\` end`;
    const segments = parseRichMessage(text);
    expect(segments.some((s) => s.kind === "block")).toBe(true);
  });

  test("never throws on random input", () => {
    for (let i = 0; i < 200; i += 1) {
      const junk = `${OCOS_FENCE_MARKER + String(Math.random())}\`\`\`\n${String(i)}`;
      expect(() => parseRichMessage(junk)).not.toThrow();
      expect(() => parseRichMessage(String(i))).not.toThrow();
    }
  });

  test("huge input completes", () => {
    const big = `${"a".repeat(50000)}${OCOS_FENCE_MARKER}\n{"type":"nope"}\n\`\`\``;
    expect(() => parseRichMessage(big)).not.toThrow();
  });
});
