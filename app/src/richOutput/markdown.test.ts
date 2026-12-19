import { describe, expect, test } from "vitest";
import { parseMarkdown } from "./markdown";

describe("parseMarkdown", () => {
  test("headings bold italic code", () => {
    const blocks = parseMarkdown(
      "## Title\n\n**bold** and *italic* and `code`",
    );
    expect(blocks.some((b) => b.type === "heading")).toBe(true);
    const para = blocks.find((b) => b.type === "paragraph");
    expect(para?.type).toBe("paragraph");
  });

  test("lists and hr", () => {
    const blocks = parseMarkdown("- one\n- two\n\n---\n\n1. first\n2. second");
    expect(blocks.some((b) => b.type === "bullet_list")).toBe(true);
    expect(blocks.some((b) => b.type === "ordered_list")).toBe(true);
    expect(blocks.some((b) => b.type === "hr")).toBe(true);
  });

  test("pipe table", () => {
    const blocks = parseMarkdown("| A | B |\n| --- | --- |\n| 1 | 2 |");
    const table = blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type === "table") {
      expect(table.headers).toEqual(["A", "B"]);
      expect(table.rows[0]).toEqual(["1", "2"]);
    }
  });

  test("links render as text with host only", () => {
    const blocks = parseMarkdown("See [docs](https://example.com/path)");
    const para = blocks[0];
    expect(para?.type).toBe("paragraph");
    if (para?.type === "paragraph") {
      const link = para.children.find((c) => c.type === "link");
      expect(link?.type).toBe("link");
      if (link?.type === "link") {
        expect(link.host).toBe("example.com");
        expect(link.text).toBe("docs");
      }
    }
  });

  test("angle brackets stay plain text", () => {
    const blocks = parseMarkdown('<script>alert(1)</script> <img onerror="x">');
    const para = blocks[0];
    if (para?.type === "paragraph") {
      const text = para.children
        .filter((c) => c.type === "text")
        .map((c) => (c.type === "text" ? c.value : ""))
        .join("");
      expect(text).toContain("<script>");
    }
  });

  test("code fence", () => {
    const blocks = parseMarkdown("```js\nconst x = 1;\n```");
    expect(blocks[0]?.type).toBe("code_fence");
  });

  test("never throws", () => {
    for (let i = 0; i < 100; i += 1) {
      expect(() => parseMarkdown(`# ${i}\n\`\`\`\n${i}`)).not.toThrow();
    }
  });
});
