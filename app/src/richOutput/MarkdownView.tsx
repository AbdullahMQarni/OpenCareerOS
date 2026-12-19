import { Box, Code, List, Table, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";
import { inlineDigest } from "./inlineKey";
import type { BlockNode, InlineNode } from "./markdown";

function InlineContent({ nodes }: { nodes: InlineNode[] }) {
  return (
    <>
      {nodes.map((node) => {
        const key =
          node.type === "text"
            ? node.value
            : node.type === "code"
              ? node.value
              : node.type === "link"
                ? `${node.text}@${node.host}`
                : inlineDigest([node]);
        switch (node.type) {
          case "text":
            return <span key={key}>{node.value}</span>;
          case "bold":
            return (
              <Text component="strong" span key={key} fw={700}>
                <InlineContent nodes={node.children} />
              </Text>
            );
          case "italic":
            return (
              <Text component="em" span key={key} fs="italic">
                <InlineContent nodes={node.children} />
              </Text>
            );
          case "code":
            return (
              <Code key={key} style={{ display: "inline" }}>
                {node.value}
              </Code>
            );
          case "link":
            return (
              <span key={key}>
                {node.text} ({node.host})
              </span>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

export function MarkdownView({ blocks }: { blocks: BlockNode[] }) {
  return (
    <StackLike>
      {blocks.map((block, idx) => {
        const key = `md-${block.type}-${idx}`;
        switch (block.type) {
          case "heading":
            return (
              <Title
                key={key}
                order={block.level}
                style={{ fontSize: block.level === 1 ? "1.25rem" : "1.05rem" }}
              >
                <InlineContent nodes={block.children} />
              </Title>
            );
          case "paragraph":
            return (
              <Text key={key} component="p" size="sm" dir="auto" m={0}>
                <InlineContent nodes={block.children} />
              </Text>
            );
          case "bullet_list":
            return (
              <List key={key} size="sm" spacing={4}>
                {block.items.map((item) => (
                  <List.Item key={`${key}-li-${inlineDigest(item)}`} dir="auto">
                    <InlineContent nodes={item} />
                  </List.Item>
                ))}
              </List>
            );
          case "ordered_list":
            return (
              <List key={key} type="ordered" size="sm" spacing={4}>
                {block.items.map((item) => (
                  <List.Item
                    key={`${key}-oli-${inlineDigest(item)}`}
                    dir="auto"
                  >
                    <InlineContent nodes={item} />
                  </List.Item>
                ))}
              </List>
            );
          case "code_fence":
            return (
              <Box
                key={key}
                component="pre"
                dir="ltr"
                style={{
                  margin: 0,
                  padding: "10px 12px",
                  borderRadius: "var(--ocos-radius-input)",
                  backgroundColor: "var(--ocos-cream)",
                  fontSize: "12px",
                  overflowX: "auto",
                  fontFamily: "ui-monospace, monospace",
                }}
              >
                <code>{block.code}</code>
              </Box>
            );
          case "table":
            return (
              <Box key={key} style={{ overflowX: "auto" }}>
                <Table striped highlightOnHover withTableBorder fz="sm">
                  <Table.Thead>
                    <Table.Tr>
                      {block.headers.map((h) => (
                        <Table.Th key={h} dir="auto">
                          {h}
                        </Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {block.rows.map((row) => (
                      <Table.Tr key={`${key}-r-${row.join("\t")}`}>
                        {row.map((cell, ci) => (
                          <Table.Td
                            key={`${key}-c-${block.headers[ci]}-${cell}`}
                            dir="auto"
                          >
                            {cell}
                          </Table.Td>
                        ))}
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Box>
            );
          case "hr":
            return (
              <Box
                key={key}
                component="hr"
                style={{
                  border: 0,
                  borderTop: "1px solid var(--ocos-sand)",
                  margin: "8px 0",
                }}
              />
            );
          default:
            return null;
        }
      })}
    </StackLike>
  );
}

function StackLike({ children }: { children: ReactNode }) {
  return (
    <Box style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {children}
    </Box>
  );
}
