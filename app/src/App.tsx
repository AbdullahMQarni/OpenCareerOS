import {
  Box,
  Button,
  Group,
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
  getProfile,
  kbCreate,
  kbList,
  type Position,
  type Profile,
} from "./api";
import { AppLayout, LanguageToggle, type PageId } from "./components/AppLayout";
import { EmptyState } from "./components/EmptyState";
import { ErrorAlert } from "./components/ErrorAlert";
import { FormModal } from "./components/FormModal";
import { Hero } from "./components/Hero";
import { RecordCard } from "./components/RecordCard";
import { StatCard } from "./components/StatCard";
import {
  formatHijriAndGregorian,
  formatNumber,
  formatPercent,
  formatYearMonth,
  yearOf,
} from "./format";
import { languageStorageKey } from "./i18n";
import {
  computeProfileCompleteness,
  extractErrorMessage,
  formatGreetingWithName,
  isDateRangeValid,
  normalizeOptional,
} from "./kb";
import { type Language, languageDirection, resolveLanguage } from "./language";
import { ApplicationsPage } from "./pages/ApplicationsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { CvsPage } from "./pages/CvsPage";
import { ExperiencePage } from "./pages/ExperiencePage";
import { KnowledgePage } from "./pages/KnowledgePage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  const { t, i18n } = useTranslation();
  const { setDirection } = useDirection();
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const language = resolveLanguage(i18n.language);

  const [activePage, setActivePage] = useState<PageId>("home");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [positions, setPositions] = useState<Position[]>([]);
  const [skillsCount, setSkillsCount] = useState(0);
  const [contactsCount, setContactsCount] = useState(0);
  const [educationCount, setEducationCount] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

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
        isDateRangeValid(values.start_date, value) ? null : t("dateOrder"),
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

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [
        posRows,
        skillRows,
        contactRows,
        educationRows,
        profileRow,
        details,
      ] = await Promise.all([
        kbList("positions"),
        kbList("skills"),
        kbList("contacts"),
        kbList("education"),
        getProfile(),
        appInfo(),
      ]);
      setPositions(posRows);
      setSkillsCount(skillRows.length);
      setContactsCount(contactRows.length);
      setEducationCount(educationRows.length);
      setProfile(profileRow);
      setInfo(details);
    } catch (err) {
      setLoadError(extractErrorMessage(err, t("loadError")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (activePage === "home") {
      void loadSummary();
    }
  }, [activePage, loadSummary]);

  const save = form.onSubmit(async (values) => {
    setSaving(true);
    setSaveError(null);
    try {
      await kbCreate("positions", {
        title: values.title.trim(),
        organization: normalizeOptional(values.organization),
        location: normalizeOptional(values.location),
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        description: normalizeOptional(values.description),
        lang: language,
      });
      form.reset();
      setAddModalOpen(false);
      await loadSummary();
    } catch (err) {
      setSaveError(extractErrorMessage(err, t("saveError")));
    } finally {
      setSaving(false);
    }
  });

  const now = new Date();
  const greetingLine = `${formatGreetingWithName(now, language, profile?.full_name)} · ${formatHijriAndGregorian(now, language)}`;
  const completeness = computeProfileCompleteness({
    profile,
    contactsCount,
    educationCount,
    skillsCount,
  });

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

  const renderPage = () => {
    switch (activePage) {
      case "home":
        return (
          <Stack gap="xl">
            <Hero
              greetingLine={greetingLine}
              headline={t("home.headline")}
              actionLabel={t("addPosition")}
              onAction={() => {
                setSaveError(null);
                setAddModalOpen(true);
              }}
              topSlot={mobileTopBar}
            />
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
              <StatCard
                variant="saffron"
                label={t("stats.positions")}
                value={formatNumber(positions.length, language)}
              />
              <StatCard
                variant="neutral"
                label={t("stats.skills")}
                value={formatNumber(skillsCount, language)}
              />
              <StatCard
                variant="sage"
                label={t("stats.completeness")}
                value={formatPercent(completeness, language)}
                progress={completeness}
              />
            </SimpleGrid>
            <Stack gap="md" aria-live="polite">
              <Title order={2}>{t("home.recentExperience")}</Title>
              {loadError && (
                <ErrorAlert
                  message={loadError}
                  retryLabel={t("retry")}
                  onRetry={() => void loadSummary()}
                />
              )}
              {loading ? (
                <Text c="var(--ocos-text-muted)">{t("loading")}</Text>
              ) : !loadError && positions.length === 0 ? (
                <EmptyState
                  title={t("emptyTitle")}
                  body={t("empty")}
                  actionLabel={t("addPosition")}
                  onAction={() => {
                    setSaveError(null);
                    setAddModalOpen(true);
                  }}
                />
              ) : (
                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
                  {positions.slice(0, 4).map(renderPositionCard)}
                </SimpleGrid>
              )}
            </Stack>
          </Stack>
        );

      case "experience":
        return (
          <ExperiencePage greetingLine={greetingLine} topSlot={mobileTopBar} />
        );
      case "knowledge":
        return (
          <KnowledgePage greetingLine={greetingLine} topSlot={mobileTopBar} />
        );
      case "cvs":
        return <CvsPage greetingLine={greetingLine} topSlot={mobileTopBar} />;
      case "applications":
        return (
          <ApplicationsPage
            greetingLine={greetingLine}
            topSlot={mobileTopBar}
          />
        );
      case "assistant":
        return (
          <AssistantPage
            greetingLine={greetingLine}
            topSlot={mobileTopBar}
            onOpenSettings={() => setActivePage("settings")}
            onNavigate={setActivePage}
          />
        );
      case "settings":
        return (
          <SettingsPage greetingLine={greetingLine} topSlot={mobileTopBar} />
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

      <FormModal
        opened={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setSaveError(null);
        }}
        title={t("newPosition")}
        error={saveError}
      >
        <form onSubmit={save}>
          <Stack gap="md">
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
                type="month"
                label={t("startDate")}
                {...form.getInputProps("start_date")}
              />
              <TextInput
                type="month"
                label={t("endDate")}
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
      </FormModal>
    </AppLayout>
  );
}
