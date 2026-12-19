import {
  Alert,
  Box,
  Button,
  Group,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invokeErrorMessage } from "../aiCard";
import {
  type MemoryEntry,
  type MemoryKind,
  memoryClear,
  memoryDelete,
  memoryList,
  memoryUpdate,
} from "../api";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";
import {
  groupMemoryByKind,
  MEMORY_ENTRY_MAX_CHARS,
  MEMORY_KIND_CHAR_CAP,
  memoryTextValid,
} from "../memory";
import { ConfirmModal } from "./ConfirmModal";

const KIND_LABEL_KEY: Record<MemoryKind, string> = {
  user_profile: "settingsPage.memory.aboutMe",
  agent_note: "settingsPage.memory.assistantNotes",
};

export function AssistantMemoryCard() {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, string>>({});
  const [clearOpen, setClearOpen] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const list = await memoryList();
      setEntries(list);
      const drafts: Record<string, string> = {};
      for (const e of list) {
        if (e.status === "active") drafts[e.id] = e.text;
      }
      setEditDraft(drafts);
    } catch {
      setLoadError(true);
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = groupMemoryByKind(entries);

  const saveEntry = async (id: string) => {
    const text = editDraft[id] ?? "";
    if (!memoryTextValid(text)) {
      setError(t("settingsPage.memory.invalidText"));
      return;
    }
    setError(null);
    setNotice(null);
    setBusyId(id);
    try {
      await memoryUpdate(id, text.trim());
      setNotice(t("settingsPage.memory.saveSuccess"));
      await load();
    } catch (err) {
      setError(invokeErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteEntry = async (id: string) => {
    setError(null);
    setNotice(null);
    setBusyId(id);
    try {
      await memoryDelete(id);
      setNotice(t("settingsPage.memory.deleteSuccess"));
      await load();
    } catch (err) {
      setError(invokeErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    setClearBusy(true);
    setError(null);
    try {
      await memoryClear();
      setClearOpen(false);
      setNotice(t("settingsPage.memory.clearSuccess"));
      await load();
    } catch (err) {
      setError(invokeErrorMessage(err));
    } finally {
      setClearBusy(false);
    }
  };

  return (
    <>
      <Box
        style={{
          backgroundColor: "var(--ocos-paper)",
          borderRadius: "var(--ocos-radius-card)",
          padding: "20px 22px",
        }}
      >
        <Stack gap="md" className="ocos-readable-fields">
          <Title order={2} style={{ fontSize: "24px" }}>
            {t("settingsPage.memory.title")}
          </Title>
          <Text size="sm" c="var(--ocos-text-muted)">
            {t("settingsPage.memory.intro")}
          </Text>

          {loadError && (
            <Alert
              role="alert"
              radius="lg"
              style={{
                backgroundColor: "var(--ocos-coral-tint)",
                color: "var(--ocos-coral-tint-text)",
              }}
            >
              <Group justify="space-between" wrap="wrap">
                <Text size="sm">{t("settingsPage.memory.loadError")}</Text>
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
              role="status"
              style={{
                backgroundColor: "var(--ocos-sage-tint)",
                color: "var(--ocos-sage-tint-text)",
              }}
            >
              {notice}
            </Alert>
          )}

          {loading ? (
            <Text size="sm" c="var(--ocos-text-muted)">
              {t("settingsPage.loading")}
            </Text>
          ) : (
            <Stack gap="lg">
              {groups.map((group) => (
                <Stack key={group.kind} gap="sm">
                  <Group justify="space-between" wrap="wrap" gap="xs">
                    <Text size="sm" fw={700}>
                      {t(KIND_LABEL_KEY[group.kind])}
                    </Text>
                    <Text size="xs" c="var(--ocos-text-muted)" dir="ltr">
                      {t("settingsPage.memory.charBudget", {
                        used: formatNumber(group.charTotal, language),
                        max: formatNumber(MEMORY_KIND_CHAR_CAP, language),
                      })}
                    </Text>
                  </Group>
                  {group.items.length === 0 ? (
                    <Text size="sm" c="var(--ocos-text-muted)">
                      {t("settingsPage.memory.emptyKind")}
                    </Text>
                  ) : (
                    group.items.map((item) => (
                      <Box
                        key={item.id}
                        style={{
                          border: "1px solid var(--ocos-border)",
                          borderRadius: "var(--ocos-radius-input)",
                          padding: "12px 14px",
                        }}
                      >
                        <Textarea
                          aria-label={t(KIND_LABEL_KEY[group.kind])}
                          value={editDraft[item.id] ?? item.text}
                          onChange={(e) =>
                            setEditDraft((prev) => ({
                              ...prev,
                              [item.id]: e.currentTarget.value,
                            }))
                          }
                          autosize
                          minRows={2}
                          maxRows={6}
                          maxLength={MEMORY_ENTRY_MAX_CHARS}
                          dir="auto"
                          disabled={busyId === item.id}
                        />
                        <Group justify="flex-end" gap="sm" mt="xs">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            color="red"
                            loading={busyId === item.id}
                            onClick={() => void deleteEntry(item.id)}
                          >
                            {t("settingsPage.memory.delete")}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            loading={busyId === item.id}
                            onClick={() => void saveEntry(item.id)}
                          >
                            {t("settingsPage.memory.save")}
                          </Button>
                        </Group>
                      </Box>
                    ))
                  )}
                </Stack>
              ))}
            </Stack>
          )}

          <Button
            type="button"
            variant="outline"
            color="red"
            onClick={() => setClearOpen(true)}
            disabled={loading || entries.length === 0}
          >
            {t("settingsPage.memory.forgetAll")}
          </Button>
        </Stack>
      </Box>

      <ConfirmModal
        opened={clearOpen}
        title={t("settingsPage.memory.clearConfirmTitle")}
        body={t("settingsPage.memory.clearConfirmBody")}
        confirmLabel={t("settingsPage.memory.forgetAll")}
        cancelLabel={t("applicationsPage.cancel")}
        onConfirm={() => void handleClearAll()}
        onClose={() => setClearOpen(false)}
        loading={clearBusy}
      />
    </>
  );
}
