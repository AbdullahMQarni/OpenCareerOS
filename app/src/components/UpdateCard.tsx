import {
  Alert,
  Box,
  Button,
  Group,
  Progress,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { useState } from "react";
import { useTranslation } from "react-i18next";

type Phase =
  "idle" | "checking" | "upToDate" | "available" | "installing" | "error";

/** Checks GitHub releases for a signed update and installs it; data stays untouched. */
export function UpdateCard() {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>("idle");
  const [update, setUpdate] = useState<Update | null>(null);
  const [progress, setProgress] = useState(0);

  const runCheck = async () => {
    setPhase("checking");
    try {
      const found = await check();
      setUpdate(found);
      setPhase(found ? "available" : "upToDate");
    } catch {
      setPhase("error");
    }
  };

  const install = async () => {
    if (!update) return;
    setPhase("installing");
    let total = 0;
    let done = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          done += event.data.chunkLength;
          if (total > 0) setProgress(Math.round((done / total) * 100));
        }
      });
      await relaunch();
    } catch {
      setPhase("error");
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
      <Stack gap="sm">
        <Title order={2} style={{ fontSize: "24px" }}>
          {t("settingsPage.updateTitle")}
        </Title>
        {phase === "upToDate" && (
          <Text size="sm">{t("settingsPage.updateNone")}</Text>
        )}
        {phase === "available" && update && (
          <Stack gap={4}>
            <Text size="sm" fw={700}>
              {t("settingsPage.updateAvailable", { version: update.version })}
            </Text>
            {update.body && (
              <Text
                size="sm"
                c="var(--ocos-text-muted)"
                style={{ whiteSpace: "pre-wrap" }}
              >
                {update.body}
              </Text>
            )}
          </Stack>
        )}
        {phase === "installing" && (
          <Stack gap={4}>
            <Text size="sm">{t("settingsPage.updateInstalling")}</Text>
            <Progress value={progress} color="var(--ocos-saffron)" />
          </Stack>
        )}
        {phase === "error" && (
          <Alert color="red" variant="light">
            {t("settingsPage.updateError")}
          </Alert>
        )}
        <Text size="sm" c="var(--ocos-text-muted)">
          {t("settingsPage.updateDataNote")}
        </Text>
        <Group>
          {phase === "available" ? (
            <Button onClick={install}>{t("settingsPage.updateInstall")}</Button>
          ) : (
            <Button
              variant="default"
              onClick={runCheck}
              loading={phase === "checking"}
              disabled={phase === "installing"}
            >
              {t("settingsPage.updateCheck")}
            </Button>
          )}
        </Group>
      </Stack>
    </Box>
  );
}
