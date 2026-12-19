import {
  Alert,
  Box,
  Button,
  Group,
  Modal,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type AppInfo,
  appInfo,
  backupArchiveExport,
  backupArchiveImport,
  backupExport,
  backupImport,
  type ImportReport,
} from "../api";
import { AiCard } from "../components/AiCard";
import { AssistantMemoryCard } from "../components/AssistantMemoryCard";
import { Hero } from "../components/Hero";
import { PlaybooksSkillsCard } from "../components/PlaybooksSkillsCard";
import { UpdateCard } from "../components/UpdateCard";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";

export interface PageProps {
  greetingLine: string;
  topSlot?: ReactNode;
}

const modalSurface = {
  content: { backgroundColor: "var(--ocos-paper)" },
  header: { backgroundColor: "var(--ocos-paper)" },
  title: {
    fontFamily: "var(--mantine-font-family-headings)",
    fontWeight: 800,
    fontSize: "20px",
  },
} as const;

export function SettingsPage({ greetingLine, topSlot }: PageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [info, setInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [archiveImportOpen, setArchiveImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setInfo(await appInfo());
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const path = await backupExport();
      setNotice(
        path
          ? t("settingsPage.exportSuccess", { path })
          : t("settingsPage.exportCancelled"),
      );
    } catch {
      setError(t("settingsPage.exportError"));
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    setError(null);
    setNotice(null);
    setImportReport(null);
    setBusy(true);
    try {
      const report = await backupImport();
      setImportOpen(false);
      if (!report) {
        setNotice(t("settingsPage.importCancelled"));
      } else {
        setImportReport(report);
        window.location.reload();
      }
    } catch {
      setError(t("settingsPage.importError"));
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveExport = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const path = await backupArchiveExport();
      setNotice(
        path
          ? t("settingsPage.archiveExportSuccess", { path })
          : t("settingsPage.exportCancelled"),
      );
    } catch {
      setError(t("settingsPage.archiveExportError"));
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveImport = async () => {
    setError(null);
    setNotice(null);
    setImportReport(null);
    setArchiveImportOpen(false);
    setBusy(true);
    try {
      const report = await backupArchiveImport();
      if (!report) {
        setNotice(t("settingsPage.importCancelled"));
      } else {
        setImportReport(report);
        setNotice(t("settingsPage.archiveImportSuccess"));
        window.location.reload();
      }
    } catch {
      setError(t("settingsPage.archiveImportError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="xl">
      <Hero
        greetingLine={greetingLine}
        headline={t("settingsPage.headline")}
        topSlot={topSlot}
      />

      {loadFailed && (
        <Alert
          role="alert"
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-coral-tint)",
            color: "var(--ocos-coral-tint-text)",
          }}
        >
          <Group justify="space-between" wrap="wrap">
            <Text size="sm">{t("settingsPage.loadError")}</Text>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              {t("settingsPage.retry")}
            </Button>
          </Group>
        </Alert>
      )}

      {error && (
        <Alert
          role="alert"
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-coral-tint)",
            color: "var(--ocos-coral-tint-text)",
          }}
        >
          {error}
        </Alert>
      )}

      {notice && (
        <Alert
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-sage-tint)",
            color: "var(--ocos-sage-tint-text)",
          }}
        >
          <Text size="sm" style={{ overflowWrap: "anywhere" }}>
            {notice}
          </Text>
        </Alert>
      )}

      <div className="ocos-grid-2">
        <Stack gap="xl">
          <Box
            style={{
              backgroundColor: "var(--ocos-paper)",
              borderRadius: "var(--ocos-radius-card)",
              padding: "20px 22px",
            }}
          >
            <Stack gap="md" className="ocos-readable-fields">
              <Title order={2} style={{ fontSize: "24px" }}>
                {t("settingsPage.backupTitle")}
              </Title>
              <Group gap="sm" wrap="wrap">
                <Button
                  loading={busy}
                  onClick={() => void handleArchiveExport()}
                >
                  {t("settingsPage.archiveExport")}
                </Button>
                <Button
                  variant="outline"
                  loading={busy}
                  color="red"
                  onClick={() => setArchiveImportOpen(true)}
                >
                  {t("settingsPage.archiveImport")}
                </Button>
              </Group>
              <Group gap="sm" wrap="wrap">
                <Button
                  variant="subtle"
                  loading={busy}
                  onClick={() => void handleExport()}
                >
                  {t("settingsPage.backupExport")}
                </Button>
                <Button
                  variant="subtle"
                  loading={busy}
                  color="red"
                  onClick={() => setImportOpen(true)}
                >
                  {t("settingsPage.backupImport")}
                </Button>
              </Group>
            </Stack>
          </Box>

          <AssistantMemoryCard />

          <PlaybooksSkillsCard />

          <UpdateCard />

          <Box
            style={{
              backgroundColor: "var(--ocos-paper)",
              borderRadius: "var(--ocos-radius-card)",
              padding: "20px 22px",
            }}
          >
            <Stack gap="sm" className="ocos-readable-fields">
              <Title order={2} style={{ fontSize: "24px" }}>
                {t("settingsPage.appInfoTitle")}
              </Title>
              {loading ? (
                <Text c="var(--ocos-text-muted)">
                  {t("settingsPage.loading")}
                </Text>
              ) : (
                info && (
                  <>
                    <Text size="sm">
                      {t("version", { version: info.version })}
                    </Text>
                    <Text size="sm">
                      {t("schemaVersion", { version: info.schema_version })}
                    </Text>
                    <Text size="sm" style={{ overflowWrap: "anywhere" }}>
                      {t("databasePath", { path: info.db_path })}
                    </Text>
                    <Text size="sm" c="var(--ocos-text-muted)">
                      {t("settingsPage.privacyNote")}
                    </Text>
                  </>
                )
              )}
            </Stack>
          </Box>
        </Stack>

        <AiCard />
      </div>

      {importReport && (
        <Text size="sm" c="var(--ocos-text-muted)">
          {Object.entries(importReport.counts).map(([entity, count]) =>
            t("settingsPage.importCounts", {
              entity,
              count: formatNumber(count, language),
            }),
          )}
        </Text>
      )}

      <ModalConfirm
        opened={archiveImportOpen}
        onClose={() => setArchiveImportOpen(false)}
        title={t("settingsPage.archiveImportConfirmTitle")}
        body={t("settingsPage.archiveImportConfirmBody")}
        confirmLabel={t("settingsPage.archiveImport")}
        cancelLabel={t("applicationsPage.cancel")}
        onConfirm={() => void handleArchiveImport()}
        loading={busy}
        destructive
      />

      <ModalConfirm
        opened={importOpen}
        onClose={() => setImportOpen(false)}
        title={t("settingsPage.importConfirmTitle")}
        body={t("settingsPage.importConfirmBody")}
        confirmLabel={t("settingsPage.importConfirmAction")}
        cancelLabel={t("applicationsPage.cancel")}
        onConfirm={() => void handleImport()}
        loading={busy}
        destructive
      />
    </Stack>
  );
}

function ModalConfirm({
  opened,
  onClose,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  loading,
  destructive,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  loading?: boolean;
  destructive?: boolean;
}) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={title}
      radius="lg"
      styles={modalSurface}
    >
      <Stack gap="md">
        <Text size="sm" c={destructive ? "var(--ocos-danger)" : undefined}>
          {body}
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            color="red"
            loading={loading}
            onClick={onConfirm}
            style={
              destructive
                ? {
                    backgroundColor: "var(--ocos-coral-tint)",
                    color: "var(--ocos-danger)",
                  }
                : undefined
            }
          >
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
