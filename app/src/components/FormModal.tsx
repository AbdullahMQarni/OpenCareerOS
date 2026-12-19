import { Modal, Stack } from "@mantine/core";
import type { ReactNode } from "react";
import { ErrorAlert } from "./ErrorAlert";

export interface FormModalProps {
  opened: boolean;
  onClose: () => void;
  title: string;
  error?: string | null;
  size?: "sm" | "md" | "lg";
  closeAriaLabel?: string;
  children: ReactNode;
}

export function FormModal({
  opened,
  onClose,
  title,
  error,
  size = "lg",
  closeAriaLabel,
  children,
}: FormModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={title}
      radius="lg"
      size={size}
      closeButtonProps={
        closeAriaLabel ? { "aria-label": closeAriaLabel } : undefined
      }
      styles={{
        content: { backgroundColor: "var(--ocos-paper)" },
        header: { backgroundColor: "var(--ocos-paper)" },
        title: {
          fontFamily: "var(--mantine-font-family-headings)",
          fontWeight: 800,
          fontSize: "20px",
        },
      }}
    >
      <Stack gap="md">
        {error && <ErrorAlert message={error} />}
        {children}
      </Stack>
    </Modal>
  );
}
