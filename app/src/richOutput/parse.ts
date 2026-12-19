import { type RichBlock, validateBlock } from "./schema";

export const OCOS_FENCE_MARKER = "```ocos-block";

export type MessageSegment =
  | { kind: "markdown"; text: string }
  | { kind: "block"; block: RichBlock }
  | { kind: "invalidBlock"; rawFence: string };

function findClosingFence(input: string, from: number): number {
  for (let pos = from; pos < input.length; pos += 1) {
    if (!input.startsWith("```", pos)) continue;
    const lineStart = input.lastIndexOf("\n", pos - 1) + 1;
    const prefix = input.slice(lineStart, pos);
    if (prefix.trim() === "") return pos;
  }
  return -1;
}

function validateFenceElements(
  jsonText: string,
  rawFence: string,
): MessageSegment[] {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return [{ kind: "invalidBlock", rawFence }];
  }
  let payload: unknown;
  try {
    payload = JSON.parse(trimmed) as unknown;
  } catch {
    return [{ kind: "invalidBlock", rawFence }];
  }
  const list = Array.isArray(payload) ? payload : [payload];
  if (list.length === 0) {
    return [{ kind: "invalidBlock", rawFence }];
  }
  const out: MessageSegment[] = [];
  for (const item of list) {
    const block = validateBlock(item);
    if (block === false) {
      out.push({ kind: "invalidBlock", rawFence });
    } else {
      out.push({ kind: "block", block });
    }
  }
  return out;
}

/**
 * Split assistant message text into markdown segments and validated blocks.
 * Never throws.
 */
export function parseRichMessage(text: string): MessageSegment[] {
  try {
    const input = typeof text === "string" ? text : "";
    const segments: MessageSegment[] = [];
    let i = 0;
    while (i < input.length) {
      const start = input.indexOf(OCOS_FENCE_MARKER, i);
      if (start === -1) {
        const rest = input.slice(i);
        if (rest.length > 0) segments.push({ kind: "markdown", text: rest });
        break;
      }
      if (start > i) {
        segments.push({ kind: "markdown", text: input.slice(i, start) });
      }
      let contentStart = start + OCOS_FENCE_MARKER.length;
      if (input.startsWith("\r\n", contentStart)) contentStart += 2;
      else if (input[contentStart] === "\n") contentStart += 1;

      const closeIdx = findClosingFence(input, contentStart);
      if (closeIdx === -1) {
        segments.push({ kind: "markdown", text: input.slice(start) });
        break;
      }
      const rawFence = input.slice(start, closeIdx + 3);
      const jsonText = input.slice(contentStart, closeIdx);
      segments.push(...validateFenceElements(jsonText, rawFence));
      i = closeIdx + 3;
    }
    return segments;
  } catch {
    return [{ kind: "markdown", text: String(text ?? "") }];
  }
}

/** Round-trip helper for tests: rejoin segments (blocks become fences). */
export function segmentsToPlainText(segments: MessageSegment[]): string {
  return segments
    .map((s) => {
      if (s.kind === "markdown") return s.text;
      if (s.kind === "invalidBlock") return s.rawFence;
      return `${OCOS_FENCE_MARKER}\n${JSON.stringify(s.block)}\n\`\`\``;
    })
    .join("");
}
