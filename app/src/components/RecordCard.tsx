import { Box, Group, Stack, Text, Title } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { Fragment, type ReactNode } from "react";
import { isLikelyLtrMetaSegment } from "../kb";
import { Tag, type TagVariant } from "./Tag";

export interface RecordCardTag {
  label: string;
  variant?: TagVariant;
}

function RecordCardMeta({ meta }: { meta: string }) {
  const parts = meta.split(" · ");
  return (
    <Text
      dir="auto"
      style={{
        fontSize: "14px",
        lineHeight: 1.5,
        color: "var(--ocos-text-muted)",
      }}
    >
      {parts.map((part, index) => (
        <Fragment key={part + String(index)}>
          {index > 0 ? " · " : null}
          {isLikelyLtrMetaSegment(part) ? <bdi dir="ltr">{part}</bdi> : part}
        </Fragment>
      ))}
    </Text>
  );
}

export interface RecordCardProps {
  year: string;
  title: string;
  meta?: string;
  description?: string;
  tags?: RecordCardTag[];
  actions?: ReactNode;
  children?: ReactNode;
}

export function RecordCard({
  year,
  title,
  meta,
  description,
  tags,
  actions,
  children,
}: RecordCardProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  return (
    <Box
      component="article"
      style={{
        backgroundColor: "var(--ocos-paper)",
        borderRadius: "var(--ocos-radius-card)",
        padding: isDesktop ? "20px 22px" : "16px 18px",
        display: "grid",
        gridTemplateColumns: "74px 1fr",
        gap: "12px",
        alignItems: "start",
      }}
    >
      <Text
        style={{
          fontFamily: "var(--mantine-font-family-headings)",
          fontSize: "26px",
          fontWeight: 900,
          lineHeight: 1.2,
          color: "var(--ocos-saffron-ink)",
        }}
      >
        {year || "—"}
      </Text>
      <Stack gap={6} style={{ minWidth: 0 }}>
        <Group
          justify="space-between"
          align="flex-start"
          gap="xs"
          wrap="nowrap"
        >
          <Title
            order={3}
            dir="auto"
            style={{
              fontSize: isDesktop ? "19px" : "17px",
              lineHeight: 1.4,
              color: "var(--ocos-text)",
              overflowWrap: "anywhere",
              minWidth: 0,
            }}
          >
            {title}
          </Title>
          {actions && (
            <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
              {actions}
            </Group>
          )}
        </Group>
        {meta && <RecordCardMeta meta={meta} />}
        {description && (
          <Text
            dir="auto"
            style={{
              fontSize: "14px",
              lineHeight: 1.65,
              color: "var(--ocos-text)",
              whiteSpace: "pre-wrap",
              display: "-webkit-box",
              WebkitLineClamp: 3,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {description}
          </Text>
        )}
        {tags && tags.length > 0 && (
          <Group gap={6} mt={4}>
            {tags.map((tag) => (
              <Tag key={tag.label} variant={tag.variant}>
                {tag.label}
              </Tag>
            ))}
          </Group>
        )}
        {children}
      </Stack>
    </Box>
  );
}
