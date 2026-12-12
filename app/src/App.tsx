import {
  Alert,
  AppShell,
  Button,
  Container,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  useDirection,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type AppInfo,
  appInfo,
  createPosition,
  listPositions,
  type Position,
} from "./api";
import { languageStorageKey } from "./i18n";
import { languageDirection, resolveLanguage } from "./language";

export default function App() {
  const { t, i18n } = useTranslation();
  const { setDirection } = useDirection();
  const [positions, setPositions] = useState<Position[]>([]);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const form = useForm({
    initialValues: {
      title: "",
      organization: "",
      start_date: "",
      end_date: "",
      description: "",
    },
    validate: {
      title: (value) => (value.trim() ? null : t("titleRequired")),
      end_date: (value, values) =>
        value && values.start_date && value < values.start_date
          ? t("dateOrder")
          : null,
    },
  });

  useEffect(() => {
    const language = resolveLanguage(i18n.language);
    document.documentElement.lang = language;
    document.title = t("appName");
    setDirection(languageDirection(language));
    try {
      localStorage.setItem(languageStorageKey, language);
    } catch {
      // Language switching remains available without persistent storage.
    }
  }, [i18n.language, setDirection, t]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [items, details] = await Promise.all([listPositions(), appInfo()]);
      setPositions(items);
      setInfo(details);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = form.onSubmit(async (values) => {
    setSaving(true);
    setSaveFailed(false);
    try {
      await createPosition({
        ...values,
        title: values.title.trim(),
        end_date: values.end_date || null,
        lang: resolveLanguage(i18n.language),
      });
      form.reset();
      await load();
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  });

  return (
    <AppShell header={{ height: 64 }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Text fw={700}>{t("appName")}</Text>
          <Button
            variant="subtle"
            onClick={() =>
              void i18n.changeLanguage(i18n.language === "ar" ? "en" : "ar")
            }
          >
            {t("switchLanguage")}
          </Button>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <Container size="md">
          <Stack gap="xl">
            <Title order={1}>{t("positions")}</Title>
            {loadFailed && (
              <Alert color="red" role="alert">
                <Stack gap="xs">
                  <Text>{t("loadError")}</Text>
                  <Button variant="light" onClick={() => void load()}>
                    {t("retry")}
                  </Button>
                </Stack>
              </Alert>
            )}
            <Stack aria-live="polite">
              {loading ? (
                <Text>{t("loading")}</Text>
              ) : (
                !loadFailed &&
                positions.length === 0 && <Text c="dimmed">{t("empty")}</Text>
              )}
              {positions.map((position) => (
                <Paper key={position.id} withBorder p="md">
                  <Stack gap="xs">
                    <Title order={2} size="h3" dir="auto">
                      {position.title}
                    </Title>
                    {position.organization && (
                      <Text dir="auto">{position.organization}</Text>
                    )}
                    {(position.start_date || position.end_date) && (
                      <Text size="sm" c="dimmed">
                        <bdi>{position.start_date}</bdi>
                        {" – "}
                        <bdi>{position.end_date || t("present")}</bdi>
                      </Text>
                    )}
                    {position.description && (
                      <Text dir="auto" style={{ whiteSpace: "pre-wrap" }}>
                        {position.description}
                      </Text>
                    )}
                  </Stack>
                </Paper>
              ))}
            </Stack>
            <Paper withBorder p="md">
              <form onSubmit={save}>
                <Stack>
                  <Title order={2} size="h3">
                    {t("newPosition")}
                  </Title>
                  {saveFailed && (
                    <Alert color="red" role="alert">
                      {t("saveError")}
                    </Alert>
                  )}
                  <TextInput
                    label={t("title")}
                    required
                    dir="auto"
                    {...form.getInputProps("title")}
                  />
                  <TextInput
                    label={t("organization")}
                    dir="auto"
                    {...form.getInputProps("organization")}
                  />
                  <SimpleGrid cols={{ base: 1, sm: 2 }}>
                    <TextInput
                      type="date"
                      label={t("startDate")}
                      dir="auto"
                      {...form.getInputProps("start_date")}
                    />
                    <TextInput
                      type="date"
                      label={t("endDate")}
                      dir="auto"
                      {...form.getInputProps("end_date")}
                    />
                  </SimpleGrid>
                  <Textarea
                    label={t("description")}
                    dir="auto"
                    autosize
                    minRows={3}
                    {...form.getInputProps("description")}
                  />
                  <Button type="submit" loading={saving}>
                    {t("save")}
                  </Button>
                </Stack>
              </form>
            </Paper>
            <Stack component="footer" gap="xs" pb="md">
              <Title order={2} size="h4">
                {t("about")}
              </Title>
              {info && (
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
                </>
              )}
            </Stack>
          </Stack>
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}
