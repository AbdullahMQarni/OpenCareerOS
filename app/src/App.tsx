import {
  Box,
  Button,
  Group,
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
  getProfile,
  inboxList,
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
  type InboxEditTarget,
  inboxCount,
  inboxEditPage,
  inboxKindToKnowledgeTab,
  type KbTabForFocus,
  normalizeFactKind,
} from "./inbox";
import {
  computeProfileCompleteness,
  extractErrorMessage,
  formatGreetingWithName,
  isDateRangeValid,
  normalizeOptional,
} from "./kb";
import { type Language, languageDirection, resolveLanguage } from "./language";
import { useBreakpoint } from "./layout/breakpoints";
import { ApplicationsPage } from "./pages/ApplicationsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { CvsPage } from "./pages/CvsPage";
import { ExperiencePage } from "./pages/ExperiencePage";
import { InboxPage } from "./pages/InboxPage";
import { KnowledgePage } from "./pages/KnowledgePage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  const { t, i18n } = useTranslation();
  const { setDirection } = useDirection();
  const isCompact = useBreakpoint() === "compact";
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
  const [inboxBadgeCount, setInboxBadgeCount] = useState(0);
  const [pendingCvId, setPendingCvId] = useState<string | null>(null);
  const [kbFocus, setKbFocus] = useState<InboxEditTarget | null>(null);
  const [knowledgeTabFocus, setKnowledgeTabFocus] =
    useState<KbTabForFocus | null>(null);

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

  const refreshInboxCount = useCallback(async () => {
    try {
      const items = await inboxList();
      setInboxBadgeCount(inboxCount(items));
    } catch {
      setInboxBadgeCount(0);
    }
  }, []);

  useEffect(() => {
    void refreshInboxCount();
  }, [refreshInboxCount]);

  useEffect(() => {
    if (activePage === "home") {
      void loadSummary();
    }
    if (activePage === "inbox") {
      void refreshInboxCount();
    }
  }, [activePage, loadSummary, refreshInboxCount]);

  const routeToFact = useCallback((kind: string, id: string) => {
    const inboxKind = normalizeFactKind(kind);
    if (!inboxKind) {
      setActivePage("knowledge");
      return;
    }
    setKbFocus({ kind: inboxKind, id });
    const tab = inboxKindToKnowledgeTab(inboxKind);
    setKnowledgeTabFocus(tab);
    setActivePage(inboxEditPage(inboxKind));
  }, []);

  const handleInboxEdit = useCallback((target: InboxEditTarget) => {
    setKbFocus(target);
    setKnowledgeTabFocus(inboxKindToKnowledgeTab(target.kind));
    setActivePage(inboxEditPage(target.kind));
  }, []);

  const clearKbFocus = useCallback(() => {
    setKbFocus(null);
    setKnowledgeTabFocus(null);
  }, []);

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

  const mobileTopBar = isCompact ? (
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
          <Stack gap="xl" className="ocos-page">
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
            <div className="ocos-grid">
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
            </div>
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
                <div className="ocos-grid">
                  {positions.slice(0, 4).map(renderPositionCard)}
                </div>
              )}
            </Stack>
          </Stack>
        );

      case "experience":
        return (
          <ExperiencePage
            greetingLine={greetingLine}
            topSlot={mobileTopBar}
            focusFact={kbFocus}
            onFocusConsumed={clearKbFocus}
          />
        );
      case "knowledge":
        return (
          <KnowledgePage
            greetingLine={greetingLine}
            topSlot={mobileTopBar}
            initialTab={knowledgeTabFocus ?? undefined}
            focusFact={kbFocus}
            onFocusConsumed={clearKbFocus}
          />
        );
      case "inbox":
        return (
          <InboxPage
            greetingLine={greetingLine}
            topSlot={mobileTopBar}
            onEditItem={handleInboxEdit}
            onInboxChanged={() => void refreshInboxCount()}
          />
        );
      case "cvs":
        return (
          <CvsPage
            greetingLine={greetingLine}
            topSlot={mobileTopBar}
            initialCvId={pendingCvId}
            onInitialCvConsumed={() => setPendingCvId(null)}
            onOpenFact={routeToFact}
          />
        );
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
            onPreviewCv={(cvId) => {
              setPendingCvId(cvId);
              setActivePage("cvs");
            }}
            onInboxMaybeChanged={() => void refreshInboxCount()}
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
      inboxBadgeCount={inboxBadgeCount}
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
            <div className="ocos-grid">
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
            </div>
            <div className="ocos-grid">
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
            </div>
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
