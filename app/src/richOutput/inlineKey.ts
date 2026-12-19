import type { InlineNode } from "./markdown";

export function inlineDigest(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.value;
        case "code":
          return `\`${node.value}\``;
        case "link":
          return `${node.text}@${node.host}`;
        case "bold":
          return `*${inlineDigest(node.children)}*`;
        case "italic":
          return `_${inlineDigest(node.children)}_`;
        default:
          return "";
      }
    })
    .join("");
}
