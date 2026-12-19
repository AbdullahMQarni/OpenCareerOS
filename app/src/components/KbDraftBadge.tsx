import { Badge } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type { KbFactMeta } from "../api";
import { draftBadgeVisible } from "../inbox";

export function KbDraftBadge({ row }: { row: Pick<KbFactMeta, "status"> }) {
  const { t } = useTranslation();
  if (!draftBadgeVisible(row)) return null;
  return (
    <Badge size="sm" variant="light" color="yellow">
      {t("kb.common.draftBadge")}
    </Badge>
  );
}
