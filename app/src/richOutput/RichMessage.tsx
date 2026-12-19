import { Box, Stack } from "@mantine/core";
import { BlockView } from "./Blocks";
import { MarkdownView } from "./MarkdownView";
import { parseMarkdown } from "./markdown";
import { parseRichMessage } from "./parse";
import type { ActionPage } from "./schema";

export interface RichMessageProps {
  text: string;
  onNavigate: (page: ActionPage) => void;
}

export function RichMessage({ text, onNavigate }: RichMessageProps) {
  const segments = parseRichMessage(text);
  return (
    <Stack gap="sm">
      {segments.map((segment) => {
        const key =
          segment.kind === "markdown"
            ? `md-${segment.text.slice(0, 48)}`
            : segment.kind === "invalidBlock"
              ? `inv-${segment.rawFence.slice(0, 48)}`
              : `blk-${segment.block.type}-${JSON.stringify(segment.block).slice(0, 48)}`;
        if (segment.kind === "markdown") {
          const trimmed = segment.text.trim();
          if (!trimmed) return null;
          const blocks = parseMarkdown(segment.text);
          return (
            <Box key={key}>
              <MarkdownView blocks={blocks} />
            </Box>
          );
        }
        if (segment.kind === "invalidBlock") {
          const blocks = parseMarkdown(segment.rawFence);
          return (
            <Box key={key}>
              <MarkdownView blocks={blocks} />
            </Box>
          );
        }
        return (
          <Box key={key}>
            <BlockView block={segment.block} onNavigate={onNavigate} />
          </Box>
        );
      })}
    </Stack>
  );
}
