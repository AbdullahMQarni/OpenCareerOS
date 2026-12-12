import { Alert, Button, Group, Text } from "@mantine/core";

export interface ErrorAlertProps {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorAlert({ message, retryLabel, onRetry }: ErrorAlertProps) {
  return (
    <Alert
      role="alert"
      radius="lg"
      style={{
        backgroundColor: "var(--ocos-coral-tint)",
        color: "var(--ocos-coral-tint-text)",
      }}
    >
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Text size="sm" dir="auto">
          {message}
        </Text>
        {onRetry && retryLabel && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </Group>
    </Alert>
  );
}
