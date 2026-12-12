import { Box, Button, Stack, Text, Title } from "@mantine/core";
import { PlusIcon } from "./icons";

export interface EmptyStateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <Box
      style={{
        backgroundColor: "var(--ocos-paper)",
        borderRadius: "var(--ocos-radius-card)",
        padding: "36px 24px",
        textAlign: "center",
      }}
    >
      <Stack align="center" gap="sm" maw={420} mx="auto">
        <Title
          order={3}
          style={{
            fontSize: "20px",
            lineHeight: 1.4,
            color: "var(--ocos-text)",
          }}
        >
          {title}
        </Title>
        <Text
          style={{
            fontSize: "15px",
            color: "var(--ocos-text-muted)",
          }}
        >
          {body}
        </Text>
        {actionLabel && onAction && (
          <Button mt="xs" leftSection={<PlusIcon />} onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </Stack>
    </Box>
  );
}
