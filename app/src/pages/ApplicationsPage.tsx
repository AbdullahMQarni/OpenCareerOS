import { Stack } from "@mantine/core";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";

export interface PageProps {
  greetingLine: string;
  topSlot?: ReactNode;
}

export function ApplicationsPage({ greetingLine, topSlot }: PageProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="xl">
      <Hero
        greetingLine={greetingLine}
        headline={t("nav.applications")}
        topSlot={topSlot}
      />
      <EmptyState title={t("comingSoon.title")} body={t("comingSoon.body")} />
    </Stack>
  );
}
