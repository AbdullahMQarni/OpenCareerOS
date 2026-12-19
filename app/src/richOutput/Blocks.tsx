import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Group,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import { ChartBlock } from "./ChartBlock";
import { cellToDisplayString, tableToCsv, tableToMarkdown } from "./csv";
import type { ActionPage, RichBlock } from "./schema";
import { hasDataRef } from "./schema";

export interface BlocksProps {
  block: RichBlock;
  onNavigate: (page: ActionPage) => void;
  /** Tool-produced blocks: numbers are from app data, not the model. */
  trustAppData?: boolean;
}

function ModelNumbersNote({ show }: { show: boolean }) {
  const { t } = useTranslation();
  if (!show) return null;
  return (
    <Text size="xs" c="var(--ocos-text-muted)">
      {t("assistantPage.rich.modelNumbersNote")}
    </Text>
  );
}

function columnIsNumeric(
  rows: (string | number | boolean | null)[][],
  colIndex: number,
): boolean {
  if (rows.length === 0) return false;
  return rows.every((row) => {
    const c = row[colIndex];
    return c === null || typeof c === "number";
  });
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore
  }
}

export function BlockView({
  block,
  onNavigate,
  trustAppData = false,
}: BlocksProps) {
  const { t } = useTranslation();
  const showModelNumbersBadge = (block: RichBlock) =>
    !trustAppData && !hasDataRef(block);

  switch (block.type) {
    case "table": {
      const showBadge = showModelNumbersBadge(block);
      return (
        <Stack gap="xs">
          {block.title && (
            <Title order={4} style={{ fontSize: "15px" }} dir="auto">
              {block.title}
            </Title>
          )}
          <ModelNumbersNote show={showBadge} />
          <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
            <Table
              striped
              highlightOnHover
              withTableBorder
              fz="sm"
              stickyHeader
            >
              <Table.Thead>
                <Table.Tr>
                  {block.columns.map((col) => (
                    <Table.Th key={col} dir="auto">
                      {col}
                    </Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {block.rows.map((row) => (
                  <Table.Tr
                    key={cellToDisplayString(row[0] ?? "") + row.join("\t")}
                  >
                    {row.map((cell, ci) => (
                      <Table.Td
                        key={`${block.columns[ci]}-${cellToDisplayString(cell)}`}
                        dir="auto"
                        ta={columnIsNumeric(block.rows, ci) ? "end" : "start"}
                      >
                        {cellToDisplayString(cell)}
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
          <Group gap="xs">
            <Button
              type="button"
              variant="subtle"
              size="compact-xs"
              onClick={() =>
                void copyText(tableToMarkdown(block.columns, block.rows))
              }
            >
              {t("assistantPage.rich.copyMarkdown")}
            </Button>
            <Button
              type="button"
              variant="subtle"
              size="compact-xs"
              onClick={() =>
                void copyText(tableToCsv(block.columns, block.rows))
              }
            >
              {t("assistantPage.rich.copyCsv")}
            </Button>
          </Group>
        </Stack>
      );
    }
    case "chart":
      return (
        <ChartBlock
          block={block}
          showModelBadge={showModelNumbersBadge(block)}
        />
      );
    case "stats":
      return (
        <Stack gap="xs">
          <ModelNumbersNote show={showModelNumbersBadge(block)} />
          <SimpleGrid cols={{ base: 1, xs: 2, sm: 3 }} spacing="sm">
            {block.items.map((item) => (
              <Card
                key={item.label}
                padding="sm"
                radius="md"
                style={{ backgroundColor: "var(--ocos-paper)" }}
              >
                <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                  {item.label}
                </Text>
                <Text fw={700} size="lg" dir="auto">
                  {item.value}
                </Text>
                {item.hint && (
                  <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                    {item.hint}
                  </Text>
                )}
              </Card>
            ))}
          </SimpleGrid>
        </Stack>
      );
    case "timeline":
      return (
        <Stack gap="sm">
          {block.items.map((item) => (
            <Box
              key={`${item.when}-${item.title}`}
              style={{
                borderInlineStart: "3px solid var(--ocos-saffron)",
                paddingInlineStart: 12,
              }}
            >
              <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                {item.when}
              </Text>
              <Text fw={600} size="sm" dir="auto">
                {item.title}
              </Text>
              {item.detail && (
                <Text size="sm" c="var(--ocos-text-muted)" dir="auto">
                  {item.detail}
                </Text>
              )}
            </Box>
          ))}
        </Stack>
      );
    case "checklist":
      return (
        <Stack gap={6}>
          {block.items.map((item) => (
            <Group key={item.text} gap="xs" wrap="nowrap" align="flex-start">
              <Checkbox
                checked={item.done === true}
                readOnly
                aria-label={item.text}
              />
              <Text size="sm" dir="auto" style={{ flex: 1 }}>
                {item.text}
              </Text>
            </Group>
          ))}
        </Stack>
      );
    case "callout": {
      const color =
        block.tone === "warning"
          ? "yellow"
          : block.tone === "success"
            ? "green"
            : "blue";
      return (
        <Alert
          color={color}
          variant="light"
          title={block.title}
          styles={{
            root: {
              backgroundColor:
                block.tone === "warning"
                  ? "var(--ocos-saffron-tint)"
                  : block.tone === "success"
                    ? "var(--ocos-sage-tint)"
                    : "var(--ocos-cream)",
            },
          }}
        >
          <Text size="sm" dir="auto">
            {block.text}
          </Text>
        </Alert>
      );
    }
    case "compare":
      return (
        <Stack gap="xs">
          {block.title && (
            <Text fw={600} size="sm" dir="auto">
              {block.title}
            </Text>
          )}
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
            <Box
              p="sm"
              style={{
                borderRadius: "var(--ocos-radius-input)",
                backgroundColor: "var(--ocos-cream)",
              }}
            >
              <Text size="xs" fw={600} c="var(--ocos-text-muted)" dir="auto">
                {block.label_before ?? t("assistantPage.rich.before")}
              </Text>
              <Text size="sm" dir="auto" style={{ whiteSpace: "pre-wrap" }}>
                {block.before}
              </Text>
            </Box>
            <Box
              p="sm"
              style={{
                borderRadius: "var(--ocos-radius-input)",
                backgroundColor: "var(--ocos-sand)",
              }}
            >
              <Text size="xs" fw={600} c="var(--ocos-text-muted)" dir="auto">
                {block.label_after ?? t("assistantPage.rich.after")}
              </Text>
              <Text size="sm" dir="auto" style={{ whiteSpace: "pre-wrap" }}>
                {block.after}
              </Text>
            </Box>
          </SimpleGrid>
        </Stack>
      );
    case "evidence":
      return (
        <Group gap="xs">
          {block.items.map((item) => (
            <Badge
              key={item.id}
              variant="outline"
              style={{ cursor: "pointer" }}
              dir="auto"
              onClick={() => void copyText(item.id)}
              title={t("assistantPage.rich.copyFactId")}
            >
              {item.label}
            </Badge>
          ))}
        </Group>
      );
    case "actions":
      return (
        <Group gap="xs">
          {block.items.map((item) => (
            <Button
              key={`${item.page}-${item.label}`}
              type="button"
              variant="light"
              size="xs"
              onClick={() => onNavigate(item.page)}
            >
              {item.label}
            </Button>
          ))}
        </Group>
      );
    default:
      return null;
  }
}
