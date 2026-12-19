import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invokeErrorMessage } from "../aiCard";
import {
  type InboxItem,
  type InboxKind,
  inboxApprove,
  inboxList,
  inboxReject,
} from "../api";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";
import { formatNumber } from "../format";
import {
  formatInboxProvenance,
  groupInboxItems,
  type InboxEditTarget,
} from "../inbox";
import { resolveLanguage } from "../language";

export interface InboxPageProps {
  greetingLine: string;
  topSlot?: ReactNode;
  onEditItem: (target: InboxEditTarget) => void;
  onInboxChanged?: () => void;
}

export function InboxPage({
  greetingLine,
  topSlot,
  onEditItem,
  onInboxChanged,
}: InboxPageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await inboxList();
      setItems(rows);
    } catch (err) {
      setLoadError(invokeErrorMessage(err));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (
    kind: InboxKind,
    id: string,
    action: "approve" | "reject",
  ) => {
    const key = `${kind}:${id}:${action}`;
    setBusyKey(key);
    setActionError(null);
    setActionMessage(null);
    try {
      if (action === "approve") {
        await inboxApprove(kind, id);
        setActionMessage(t("inboxPage.approved"));
      } else {
        await inboxReject(kind, id);
        setActionMessage(t("inboxPage.rejected"));
      }
      await load();
      onInboxChanged?.();
    } catch (err) {
      setActionError(invokeErrorMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  const groups = groupInboxItems(items);

  return (
    <Stack gap="xl">
      <Box
        role="status"
        aria-live="polite"
        aria-atomic
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clip: "rect(0,0,0,0)",
        }}
      >
        {actionMessage}
      </Box>

      <Hero
        greetingLine={greetingLine}
        headline={t("inboxPage.headline")}
        topSlot={topSlot}
      />

      <Text size="sm" c="var(--ocos-text-muted)">
        {t("inboxPage.intro")}
      </Text>

      {loadError && (
        <Alert color="red" variant="light" role="alert">
          <Group justify="space-between" wrap="wrap">
            <Text size="sm" style={{ flex: 1 }} dir="auto">
              {loadError}
            </Text>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => void load()}
            >
              {t("retry")}
            </Button>
          </Group>
        </Alert>
      )}

      {actionError && (
        <Alert color="red" variant="light" role="alert">
          {actionError}
        </Alert>
      )}

      {loading ? (
        <Text c="var(--ocos-text-muted)">{t("inboxPage.loading")}</Text>
      ) : groups.length === 0 ? (
        <EmptyState
          title={t("inboxPage.emptyTitle")}
          body={t("inboxPage.emptyBody")}
        />
      ) : (
        <Stack gap="lg">
          {groups.map((group) => (
            <Stack key={group.kind} gap="sm">
              <Title order={2} style={{ fontSize: "18px" }}>
                {t(`inboxPage.kinds.${group.kind}`)}
                <Badge ms="sm" size="sm" variant="light">
                  {formatNumber(group.items.length, language)}
                </Badge>
              </Title>
              <Stack gap="sm">
                {group.items.map((item) => {
                  const rowKey = `${item.kind}:${item.id}`;
                  return (
                    <Paper key={rowKey} withBorder radius="md" p="md">
                      <Stack gap="xs">
                        <Text size="sm" fw={600} dir="auto">
                          {item.title}
                        </Text>
                        {item.detail ? (
                          <Text size="sm" c="var(--ocos-text-muted)" dir="auto">
                            {item.detail}
                          </Text>
                        ) : null}
                        <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                          {formatInboxProvenance(
                            item.source,
                            item.source_detail,
                          )}
                        </Text>
                        <Group gap="sm" mt="xs">
                          <Button
                            type="button"
                            size="xs"
                            loading={busyKey === `${rowKey}:approve`}
                            onClick={() =>
                              void runAction(item.kind, item.id, "approve")
                            }
                          >
                            {t("inboxPage.approve")}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="default"
                            disabled={busyKey !== null}
                            onClick={() =>
                              onEditItem({ kind: item.kind, id: item.id })
                            }
                          >
                            {t("inboxPage.edit")}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="light"
                            color="gray"
                            loading={busyKey === `${rowKey}:reject`}
                            onClick={() =>
                              void runAction(item.kind, item.id, "reject")
                            }
                          >
                            {t("inboxPage.reject")}
                          </Button>
                        </Group>
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
