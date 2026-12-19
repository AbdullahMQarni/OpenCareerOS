import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invokeErrorMessage } from "../aiCard";
import {
  type PlaybookInfo,
  type PlaybookProblem,
  playbooksList,
  skillApprove,
  skillReject,
} from "../api";
import { groupPlaybooksBySource, playbookNeedsDecision } from "../playbooks";

const SOURCE_LABEL_KEY: Record<PlaybookInfo["source"], string> = {
  bundled: "settingsPage.playbooks.sourceBundled",
  user: "settingsPage.playbooks.sourceUser",
  proposed: "settingsPage.playbooks.sourceProposed",
};

const BUNDLED_LABEL_KEY: Record<string, string> = {
  apply: "assistantPage.playbooks.apply",
  "follow-through": "assistantPage.playbooks.followThrough",
  prepare: "assistantPage.playbooks.prepare",
  capture: "assistantPage.playbooks.capture",
};

function bundledLabel(
  name: string,
  source: string,
  t: (key: string) => string,
): string {
  const key = source === "bundled" ? BUNDLED_LABEL_KEY[name] : undefined;
  return key ? t(key) : name;
}

export function PlaybooksSkillsCard() {
  const { t } = useTranslation();

  const [playbooks, setPlaybooks] = useState<PlaybookInfo[]>([]);
  const [problems, setProblems] = useState<PlaybookProblem[]>([]);
  const [folder, setFolder] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyName, setBusyName] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const result = await playbooksList();
      setPlaybooks(result.playbooks);
      setProblems(result.problems);
      setFolder(result.folder);
    } catch {
      setLoadError(true);
      setPlaybooks([]);
      setProblems([]);
      setFolder("");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = groupPlaybooksBySource(playbooks);

  const decide = async (name: string, approve: boolean) => {
    setError(null);
    setNotice(null);
    setBusyName(name);
    try {
      if (approve) await skillApprove(name);
      else await skillReject(name);
      setNotice(
        approve
          ? t("settingsPage.playbooks.approveSuccess", { name })
          : t("settingsPage.playbooks.rejectSuccess", { name }),
      );
      await load();
    } catch (err) {
      setError(invokeErrorMessage(err));
    } finally {
      setBusyName(null);
    }
  };

  return (
    <Box
      style={{
        backgroundColor: "var(--ocos-paper)",
        borderRadius: "var(--ocos-radius-card)",
        padding: "20px 22px",
      }}
    >
      <Stack gap="md" className="ocos-readable-fields">
        <Title order={2} style={{ fontSize: "24px" }}>
          {t("settingsPage.playbooks.title")}
        </Title>
        <Text size="sm" c="var(--ocos-text-muted)">
          {t("settingsPage.playbooks.intro")}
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
              <Text size="sm">{t("settingsPage.playbooks.loadError")}</Text>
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

        {folder ? (
          <Text
            size="xs"
            c="var(--ocos-text-muted)"
            style={{ overflowWrap: "anywhere" }}
            dir="ltr"
          >
            {t("settingsPage.playbooks.folder", { path: folder })}
          </Text>
        ) : null}

        {problems.length > 0 && (
          <Stack gap="xs" role="alert">
            <Text size="sm" fw={600} c="var(--ocos-danger)">
              {t("settingsPage.playbooks.problemsTitle")}
            </Text>
            {problems.map((p) => (
              <Text key={`${p.file}:${p.error}`} size="xs" dir="auto">
                <Text span fw={600} dir="ltr">
                  {p.file}
                </Text>
                {": "}
                {p.error}
              </Text>
            ))}
          </Stack>
        )}

        {loading ? (
          <Text size="sm" c="var(--ocos-text-muted)">
            {t("settingsPage.loading")}
          </Text>
        ) : groups.length === 0 ? (
          <Text size="sm" c="var(--ocos-text-muted)">
            {t("settingsPage.playbooks.empty")}
          </Text>
        ) : (
          <Stack gap="lg">
            {groups.map((group) => (
              <Stack key={group.source} gap="sm">
                <Text size="sm" fw={700}>
                  {t(SOURCE_LABEL_KEY[group.source])}
                </Text>
                {group.items.map((item) => (
                  <Box
                    key={`${group.source}-${item.name}`}
                    style={{
                      border: "1px solid var(--ocos-border)",
                      borderRadius: "var(--ocos-radius-input)",
                      padding: "12px 14px",
                    }}
                  >
                    <Group justify="space-between" wrap="wrap" gap="xs" mb={4}>
                      <Text size="sm" fw={600} dir="auto">
                        {bundledLabel(item.name, item.source, t)}
                      </Text>
                      <Badge size="sm" variant="light">
                        {t(SOURCE_LABEL_KEY[item.source])}
                      </Badge>
                    </Group>
                    {item.description ? (
                      <Text
                        size="sm"
                        c="var(--ocos-text-muted)"
                        dir="auto"
                        mb="xs"
                      >
                        {item.description}
                      </Text>
                    ) : null}
                    {item.tools.length > 0 ? (
                      <Group
                        gap={6}
                        mb="xs"
                        aria-label={t("settingsPage.playbooks.toolsLabel")}
                      >
                        {item.tools.map((tool) => (
                          <Badge
                            key={tool}
                            size="xs"
                            variant="outline"
                            color="gray"
                            tt="none"
                          >
                            {t(`agent.${tool}`, { defaultValue: tool })}
                          </Badge>
                        ))}
                      </Group>
                    ) : null}
                    {playbookNeedsDecision(item.source) ? (
                      <Group gap="sm">
                        <Button
                          type="button"
                          size="xs"
                          loading={busyName === item.name}
                          onClick={() => void decide(item.name, true)}
                        >
                          {t("settingsPage.playbooks.approve")}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          color="red"
                          loading={busyName === item.name}
                          onClick={() => void decide(item.name, false)}
                        >
                          {t("settingsPage.playbooks.reject")}
                        </Button>
                      </Group>
                    ) : null}
                  </Box>
                ))}
              </Stack>
            ))}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
