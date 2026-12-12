import {
  Alert,
  Box,
  Button,
  Group,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  useDirection,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useMediaQuery } from "@mantine/hooks";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type AppInfo,
  appInfo,
  createPosition,
  listPositions,
  type Position,
} from "./api";
import { AppLayout, LanguageToggle, type PageId } from "./components/AppLayout";
import { EmptyState } from "./components/EmptyState";
import { Hero } from "./components/Hero";
import { RecordCard } from "./components/RecordCard";
import { StatCard } from "./components/StatCard";
import {
  formatHijriAndGregorian,
  formatNumber,
  formatYearMonth,
  greeting,
  yearOf,
} from "./format";
import { languageStorageKey } from "./i18n";
import { type Language, languageDirection, resolveLanguage } from "./language";

export default function App() {
  const { t, i18n } = useTranslation();
  const { setDirection } = useDirection();
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const language = resolveLanguage(i18n.language);

  const [activePage, setActivePage] = useState<PageId>("home");
  const [addModalOpen, setAddModalOpen] = useState(false);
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
      location: "",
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
    document.documentElement.lang = language;
    document.documentElement.dir = languageDirection(language);
    document.title = t("appName");
    setDirection(languageDirection(language));
    try {
      localStorage.setItem(languageStorageKey, language);
    } catch {
      // Language switching remains available without persistent storage.
    }
  }, [language, setDirection, t]);

  const handleLanguageChange = useCallback(
    (nextLang: Language) => {
      if (nextLang !== language) {
        void i18n.changeLanguage(nextLang);
      }
    },
    [i18n, language],
  );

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
        title: values.title.trim(),
        organization: values.organization.trim() || null,
        location: values.location.trim() || null,
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        description: values.description.trim() || null,
        lang: language,
      });
      form.reset();
      setAddModalOpen(false);
      await load();
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  });

  const now = new Date();
  const greetingLine = `${greeting(now, language)} · ${formatHijriAndGregorian(now, language)}`;

  const mobileTopBar = !isDesktop ? (
    <Group justify="space-between" align="center" mb="xs">
      <Group gap={0}>
        <Text
          component="span"
          style={{
            fontFamily: "var(--mantine-font-family-headings)",
            fontSize: "20px",
            fontWeight: 900,
            color: "var(--ocos-on-ink)",
          }}
        >
          {t("wordmark")}
        </Text>
        <Text
          component="span"
          style={{
            fontFamily: "var(--mantine-font-family-headings)",
            fontSize: "20px",
            fontWeight: 900,
            color: "var(--ocos-saffron)",
          }}
        >
          .
        </Text>
      </Group>
      <Box style={{ width: "120px" }}>
        <LanguageToggle
          language={language}
          onChange={handleLanguageChange}
          ariaLabel={t("switchLanguage")}
        />
      </Box>
    </Group>
  ) : undefined;

  const renderPositionCard = (position: Position) => {
    const startFormatted = formatYearMonth(position.start_date, language);
    const endFormatted = position.end_date
      ? formatYearMonth(position.end_date, language)
      : position.start_date
        ? t("present")
        : "";
    const dateRange =
      startFormatted && endFormatted
        ? `${startFormatted} – ${endFormatted}`
        : startFormatted || endFormatted;

    const metaParts = [
      position.organization,
      position.location,
      dateRange,
    ].filter(Boolean);

    const tags =
      position.start_date && !position.end_date
        ? [{ label: t("present"), variant: "positive" as const }]
        : undefined;

    return (
      <RecordCard
        key={position.id}
        year={yearOf(position.start_date, language)}
        title={position.title}
        meta={metaParts.join(" · ") || undefined}
        description={position.description || undefined}
        tags={tags}
      />
    );
  };

  const renderPositionsSection = (limit?: number) => {
    const visiblePositions =
      typeof limit === "number" ? positions.slice(0, limit) : positions;

    return (
      <Stack gap="md" aria-live="polite">
        {loadFailed && (
          <Alert
            role="alert"
            radius="lg"
            style={{
              backgroundColor: "var(--ocos-coral-tint)",
              color: "var(--ocos-coral-tint-text)",
            }}
          >
            <Group justify="space-between" align="center" wrap="wrap">
              <Text size="sm">{t("loadError")}</Text>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                {t("retry")}
              </Button>
            </Group>
          </Alert>
        )}

        {loading ? (
          <Text c="var(--ocos-text-muted)">{t("loading")}</Text>
        ) : !loadFailed && visiblePositions.length === 0 ? (
          <EmptyState
            title={t("emptyTitle")}
            body={t("empty")}
            actionLabel={t("addPosition")}
            onAction={() => setAddModalOpen(true)}
          />
        ) : (
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
            {visiblePositions.map(renderPositionCard)}
          </SimpleGrid>
        )}
      </Stack>
    );
  };

  const renderPage = () => {
    switch (activePage) {
      case "home":
        return (
          <Stack gap="xl">
            <Hero
              greetingLine={greetingLine}
              headline={t("home.headline")}
              actionLabel={t("addPosition")}
              onAction={() => setAddModalOpen(true)}
              topSlot={mobileTopBar}
            />
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
              <StatCard
                variant="saffron"
                label={t("stats.positions")}
                value={formatNumber(positions.length, language)}
              />
              <StatCard
                variant="sage"
                label={t("stats.completeness")}
                value="—"
              />
              <StatCard variant="neutral" label={t("stats.cvs")} value="—" />
            </SimpleGrid>
            <Stack gap="md">
              <Title order={2}>{t("home.recentExperience")}</Title>
              {renderPositionsSection(4)}
            </Stack>
          </Stack>
        );

      case "experience":
        return (
          <Stack gap="xl">
            <Hero
              greetingLine={greetingLine}
              headline={t("positions")}
              actionLabel={t("addPosition")}
              onAction={() => setAddModalOpen(true)}
              topSlot={mobileTopBar}
            />
            {renderPositionsSection()}
          </Stack>
        );

      case "skills":
        return (
          <Stack gap="xl">
            <Hero
              greetingLine={greetingLine}
              headline={t("comingSoon.skillsHeadline")}
              topSlot={mobileTopBar}
            />
            <EmptyState
              title={t("comingSoon.title")}
              body={t("comingSoon.body")}
            />
          </Stack>
        );

      case "cvs":
        return (
          <Stack gap="xl">
            <Hero
              greetingLine={greetingLine}
              headline={t("comingSoon.cvsHeadline")}
              topSlot={mobileTopBar}
            />
            <EmptyState
              title={t("comingSoon.title")}
              body={t("comingSoon.body")}
            />
          </Stack>
        );

      case "applications":
        return (
          <Stack gap="xl">
            <Hero
              greetingLine={greetingLine}
              headline={t("comingSoon.applicationsHeadline")}
              topSlot={mobileTopBar}
            />
            <EmptyState
              title={t("comingSoon.title")}
              body={t("comingSoon.body")}
            />
          </Stack>
        );
    }
  };

  return (
    <AppLayout
      activePage={activePage}
      onNavigate={setActivePage}
      language={language}
      onLanguageChange={handleLanguageChange}
    >
      <Stack gap="xl">
        {renderPage()}

        {info && (
          <Box
            component="footer"
            pt="md"
            style={{
              borderBlockStart: "1px solid var(--ocos-sand)",
              color: "var(--ocos-text-muted)",
            }}
          >
            <Group gap="lg" wrap="wrap">
              <Text size="xs">{t("version", { version: info.version })}</Text>
              <Text size="xs">
                {t("schemaVersion", { version: info.schema_version })}
              </Text>
              <Text size="xs" style={{ overflowWrap: "anywhere" }}>
                {t("databasePath", { path: info.db_path })}
              </Text>
            </Group>
          </Box>
        )}
      </Stack>

      <Modal
        opened={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setSaveFailed(false);
        }}
        title={t("newPosition")}
        radius="lg"
        size="lg"
        styles={{
          content: {
            backgroundColor: "var(--ocos-paper)",
          },
          header: {
            backgroundColor: "var(--ocos-paper)",
          },
          title: {
            fontFamily: "var(--mantine-font-family-headings)",
            fontWeight: 800,
            fontSize: "20px",
          },
        }}
      >
        <form onSubmit={save}>
          <Stack gap="md">
            {saveFailed && (
              <Alert
                role="alert"
                radius="md"
                style={{
                  backgroundColor: "var(--ocos-coral-tint)",
                  color: "var(--ocos-coral-tint-text)",
                }}
              >
                {t("saveError")}
              </Alert>
            )}
            <TextInput
              label={t("title")}
              required
              dir="auto"
              {...form.getInputProps("title")}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label={t("organization")}
                dir="auto"
                {...form.getInputProps("organization")}
              />
              <TextInput
                label={t("location")}
                dir="auto"
                {...form.getInputProps("location")}
              />
            </SimpleGrid>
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
            <Group justify="flex-end" gap="sm" mt="xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddModalOpen(false)}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" loading={saving}>
                {t("save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </AppLayout>
  );
}
