export type InlineNode =
  | { type: "text"; value: string }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "code"; value: string }
  | { type: "link"; text: string; host: string };

export type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3; children: InlineNode[] }
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "bullet_list"; items: InlineNode[][] }
  | { type: "ordered_list"; items: InlineNode[][] }
  | { type: "code_fence"; language: string; code: string }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" };

function hostFromUrl(url: string): string {
  const trimmed = url.trim();
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      return new URL(trimmed).host || trimmed;
    }
  } catch {
    // fall through
  }
  return trimmed.replace(/^\/+/, "").split(/[/?#]/)[0] || trimmed;
}

function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end !== -1) {
        nodes.push({
          type: "bold",
          children: parseInline(text.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }
    if (text.startsWith("*", i) && !text.startsWith("**", i)) {
      const end = text.indexOf("*", i + 1);
      if (end !== -1) {
        nodes.push({
          type: "italic",
          children: parseInline(text.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        nodes.push({ type: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === "[") {
      const closeBracket = text.indexOf("]", i + 1);
      const openParen =
        closeBracket !== -1 ? text.indexOf("(", closeBracket + 1) : -1;
      const closeParen =
        openParen !== -1 ? text.indexOf(")", openParen + 1) : -1;
      if (
        closeBracket !== -1 &&
        openParen === closeBracket + 1 &&
        closeParen !== -1
      ) {
        const linkText = text.slice(i + 1, closeBracket);
        const url = text.slice(openParen + 1, closeParen);
        nodes.push({
          type: "link",
          text: linkText,
          host: hostFromUrl(url),
        });
        i = closeParen + 1;
        continue;
      }
    }
    const nextSpecial = (() => {
      const indices = ["**", "*", "`", "["]
        .map((m) => {
          const idx = text.indexOf(m, i + 1);
          return idx === -1 ? Number.POSITIVE_INFINITY : idx;
        })
        .filter((n) => n !== Number.POSITIVE_INFINITY);
      return indices.length ? Math.min(...indices) : text.length;
    })();
    const sliceEnd =
      nextSpecial === Number.POSITIVE_INFINITY ? text.length : nextSpecial;
    if (sliceEnd > i) {
      nodes.push({ type: "text", value: text.slice(i, sliceEnd) });
      i = sliceEnd;
    } else {
      nodes.push({ type: "text", value: text.charAt(i) });
      i += 1;
    }
  }
  return nodes;
}

function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.includes("|") && t.replace(/[|\s-:]/g, "").length > 0;
}

function parseTableRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|")) row = row.slice(0, -1);
  return row.split("|").map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line);
  return (
    cells.length > 0 &&
    cells.every((c) => /^:?-{1,}:?$/.test(c.replace(/\s/g, "")))
  );
}

/**
 * Safe markdown subset parser. Never throws; never emits HTML.
 */
export function parseMarkdown(source: string): BlockNode[] {
  try {
    const input = typeof source === "string" ? source : "";
    const lines = input.replace(/\r\n/g, "\n").split("\n");
    const blocks: BlockNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i] ?? "";
      const trimmed = line.trim();

      if (trimmed === "") {
        i += 1;
        continue;
      }

      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        blocks.push({ type: "hr" });
        i += 1;
        continue;
      }

      const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
      if (heading?.[1] && heading[2]) {
        blocks.push({
          type: "heading",
          level: heading[1].length as 1 | 2 | 3,
          children: parseInline(heading[2]),
        });
        i += 1;
        continue;
      }

      if (trimmed.startsWith("```")) {
        const lang = trimmed.slice(3).trim();
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
          codeLines.push(lines[i] ?? "");
          i += 1;
        }
        if (i < lines.length) i += 1;
        blocks.push({
          type: "code_fence",
          language: lang,
          code: codeLines.join("\n"),
        });
        continue;
      }

      if (
        isTableRow(line) &&
        i + 1 < lines.length &&
        isTableSeparator(lines[i + 1] ?? "")
      ) {
        const headers = parseTableRow(line);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && isTableRow(lines[i] ?? "")) {
          rows.push(parseTableRow(lines[i] ?? ""));
          i += 1;
        }
        blocks.push({ type: "table", headers, rows });
        continue;
      }

      if (/^[-*+]\s+/.test(trimmed)) {
        const items: InlineNode[][] = [];
        while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? "").trim())) {
          const itemText = (lines[i] ?? "").trim().replace(/^[-*+]\s+/, "");
          items.push(parseInline(itemText));
          i += 1;
        }
        blocks.push({ type: "bullet_list", items });
        continue;
      }

      if (/^\d+[.)]\s+/.test(trimmed)) {
        const items: InlineNode[][] = [];
        while (
          i < lines.length &&
          /^\d+[.)]\s+/.test((lines[i] ?? "").trim())
        ) {
          const itemText = (lines[i] ?? "").trim().replace(/^\d+[.)]\s+/, "");
          items.push(parseInline(itemText));
          i += 1;
        }
        blocks.push({ type: "ordered_list", items });
        continue;
      }

      const paraLines: string[] = [line];
      i += 1;
      while (i < lines.length) {
        const next = lines[i] ?? "";
        if (next.trim() === "") break;
        if (
          /^(#{1,3})\s/.test(next.trim()) ||
          next.trim().startsWith("```") ||
          isTableRow(next) ||
          /^[-*+]\s+/.test(next.trim()) ||
          /^\d+[.)]\s+/.test(next.trim()) ||
          /^(-{3,}|\*{3,}|_{3,})$/.test(next.trim())
        ) {
          break;
        }
        paraLines.push(next);
        i += 1;
      }
      blocks.push({
        type: "paragraph",
        children: parseInline(paraLines.join("\n")),
      });
    }

    return blocks;
  } catch {
    return [
      {
        type: "paragraph",
        children: [{ type: "text", value: String(source ?? "") }],
      },
    ];
  }
}
