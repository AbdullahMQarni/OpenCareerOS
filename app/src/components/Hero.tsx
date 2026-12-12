import { Box, Button, Group, Stack, Text, Title } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import type { ReactNode } from "react";
import { PlusIcon } from "./icons";

export interface HeroProps {
  greetingLine: string;
  headline: string;
  actionLabel?: string;
  onAction?: () => void;
  topSlot?: ReactNode;
}

export function Hero({
  greetingLine,
  headline,
  actionLabel,
  onAction,
  topSlot,
}: HeroProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  return (
    <Box component="section" className="ocos-hero">
      <Stack gap={isDesktop ? "md" : "sm"}>
        {topSlot && <Box>{topSlot}</Box>}
        <Group justify="space-between" align="flex-end" gap="lg" wrap="wrap">
          <Stack gap={6} style={{ flex: "1 1 280px", minWidth: 0 }}>
            <Text
              style={{
                fontSize: "14px",
                color: "var(--ocos-on-ink-muted)",
                lineHeight: 1.5,
              }}
            >
              {greetingLine}
            </Text>
            <Title
              order={1}
              style={{
                fontSize: isDesktop ? "60px" : "38px",
                fontWeight: 900,
                lineHeight: isDesktop ? 1.2 : 1.3,
                color: "var(--ocos-on-ink)",
              }}
            >
              {headline}
            </Title>
          </Stack>
          {actionLabel && onAction && (
            <Button
              leftSection={<PlusIcon />}
              onClick={onAction}
              style={{ flexShrink: 0 }}
            >
              {actionLabel}
            </Button>
          )}
        </Group>
      </Stack>
    </Box>
  );
}
