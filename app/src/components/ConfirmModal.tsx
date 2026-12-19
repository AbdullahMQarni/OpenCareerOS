import { Alert, Button, Group, Modal, Stack, Text } from "@mantine/core";

export interface ConfirmModalProps {
  opened: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  closeAriaLabel?: string;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({
  opened,
  title,
  body,
  confirmLabel,
  cancelLabel,
  closeAriaLabel,
  loading = false,
  error = null,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={title}
      radius="lg"
      size="sm"
      closeButtonProps={
        closeAriaLabel ? { "aria-label": closeAriaLabel } : undefined
      }
      styles={{
        content: { backgroundColor: "var(--ocos-paper)" },
        header: { backgroundColor: "var(--ocos-paper)" },
        title: {
          fontFamily: "var(--mantine-font-family-headings)",
          fontWeight: 800,
          fontSize: "19px",
        },
      }}
    >
      <Stack gap="md">
        {error && (
          <Alert
            role="alert"
            radius="md"
            style={{
              backgroundColor: "var(--ocos-coral-tint)",
              color: "var(--ocos-coral-tint-text)",
            }}
          >
            {error}
          </Alert>
        )}
        <Text size="sm" dir="auto">
          {body}
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant="subtle"
            className="ocos-btn-destructive"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
