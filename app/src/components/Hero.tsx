import { Box, Button, Group, Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";
import { PlusIcon } from "./icons";

export interface HeroProps {
  greetingLine: string;
  headline: string;
  actionLabel?: string;
  onAction?: () => void;
  topSlot?: ReactNode;
  compact?: boolean;
}

export function Hero({
  greetingLine,
  headline,
  actionLabel,
  onAction,
  topSlot,
  compact,
}: HeroProps) {
  return (
    <Box
      component="section"
      className={compact ? "ocos-hero ocos-hero--compact" : "ocos-hero"}
    >
      <Stack gap={compact ? "sm" : "md"}>
        {topSlot && <Box>{topSlot}</Box>}
        <Group justify="space-between" align="flex-end" gap="lg" wrap="wrap">
          <Stack gap={6} className="ocos-hero-headline-wrap">
            <Text className="ocos-hero-greeting">{greetingLine}</Text>
            <Title order={1} className="ocos-hero-title">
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
