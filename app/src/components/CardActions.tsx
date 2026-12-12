import { ActionIcon, Group } from "@mantine/core";
import { EditIcon, TrashIcon } from "./icons";

export interface CardActionsProps {
  editLabel: string;
  deleteLabel: string;
  onEdit: () => void;
  onDelete: () => void;
  size?: "sm" | "md";
}

export function CardActions({
  editLabel,
  deleteLabel,
  onEdit,
  onDelete,
  size = "md",
}: CardActionsProps) {
  const iconSize = size === "sm" ? 15 : 17;
  const targetSize = size === "sm" ? 36 : 44;

  return (
    <Group gap={4} wrap="nowrap">
      <ActionIcon
        variant="subtle"
        aria-label={editLabel}
        onClick={onEdit}
        style={{
          minWidth: targetSize,
          minHeight: targetSize,
          color: "var(--ocos-text-muted)",
        }}
      >
        <EditIcon width={iconSize} height={iconSize} />
      </ActionIcon>
      <ActionIcon
        variant="subtle"
        aria-label={deleteLabel}
        className="ocos-btn-destructive"
        onClick={onDelete}
        style={{
          minWidth: targetSize,
          minHeight: targetSize,
        }}
      >
        <TrashIcon width={iconSize} height={iconSize} />
      </ActionIcon>
    </Group>
  );
}
