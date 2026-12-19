import { Box, Stack, Tabs, Text } from "@mantine/core";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Certificate,
  type Contact,
  type Education,
  getProfile,
  kbList,
  type Position,
  type Profile,
  type Project,
  type Skill,
  type Language as SpokenLanguage,
} from "../api";
import { ErrorAlert } from "../components/ErrorAlert";
import { Hero } from "../components/Hero";
import type { InboxEditTarget, KbTabForFocus } from "../inbox";
import { extractErrorMessage } from "../kb";
import { resolveLanguage } from "../language";
import { CertificatesTab } from "./kb/CertificatesTab";
import { EducationTab } from "./kb/EducationTab";
import { LanguagesTab } from "./kb/LanguagesTab";
import { ProfileTab } from "./kb/ProfileTab";
import { ProjectsTab } from "./kb/ProjectsTab";
import { SkillsTab } from "./kb/SkillsTab";

export interface PageProps {
  greetingLine: string;
  topSlot?: ReactNode;
  initialTab?: KbTabForFocus;
  focusFact?: InboxEditTarget | null;
  onFocusConsumed?: () => void;
}

type KbTab =
  | "profile"
  | "skills"
  | "education"
  | "projects"
  | "certificates"
  | "languages";

export function KnowledgePage({
  greetingLine,
  topSlot,
  initialTab,
  focusFact,
  onFocusConsumed,
}: PageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [activeTab, setActiveTab] = useState<KbTab>("profile");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [education, setEducation] = useState<Education[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [languages, setLanguages] = useState<SpokenLanguage[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [
        profileRow,
        contactRows,
        skillRows,
        educationRows,
        projectRows,
        certificateRows,
        languageRows,
        positionRows,
      ] = await Promise.all([
        getProfile(),
        kbList("contacts"),
        kbList("skills"),
        kbList("education"),
        kbList("projects"),
        kbList("certificates"),
        kbList("languages"),
        kbList("positions"),
      ]);
      setProfile(profileRow);
      setContacts(contactRows);
      setSkills(skillRows);
      setEducation(educationRows);
      setProjects(projectRows);
      setCertificates(certificateRows);
      setLanguages(languageRows);
      setPositions(positionRows);
    } catch (err) {
      setLoadError(extractErrorMessage(err, t("kb.common.loadError")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <Stack gap="xl">
      <Hero
        greetingLine={greetingLine}
        headline={t("kb.title")}
        topSlot={topSlot}
      />

      <Box aria-live="polite">
        {loadError && (
          <ErrorAlert
            message={loadError}
            retryLabel={t("kb.common.retry")}
            onRetry={() => void load()}
          />
        )}

        {loading ? (
          <Text c="var(--ocos-text-muted)">{t("kb.common.loading")}</Text>
        ) : (
          <Tabs
            value={activeTab}
            onChange={(val) => setActiveTab((val as KbTab) ?? "profile")}
            color="saffron.8"
            styles={{
              list: {
                borderBottomColor: "var(--ocos-sand)",
                marginBottom: "20px",
                flexWrap: "wrap",
              },
              tab: {
                minHeight: "44px",
                fontWeight: 600,
                fontSize: "14px",
              },
            }}
          >
            <Tabs.List>
              <Tabs.Tab value="profile">{t("kb.tabs.profile")}</Tabs.Tab>
              <Tabs.Tab value="skills">{t("kb.tabs.skills")}</Tabs.Tab>
              <Tabs.Tab value="education">{t("kb.tabs.education")}</Tabs.Tab>
              <Tabs.Tab value="projects">{t("kb.tabs.projects")}</Tabs.Tab>
              <Tabs.Tab value="certificates">
                {t("kb.tabs.certificates")}
              </Tabs.Tab>
              <Tabs.Tab value="languages">{t("kb.tabs.languages")}</Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="profile">
              <ProfileTab
                language={language}
                profile={profile}
                contacts={contacts}
                onReload={load}
              />
            </Tabs.Panel>

            <Tabs.Panel value="skills">
              <SkillsTab
                skills={skills}
                onReload={load}
                focusFactId={
                  focusFact?.kind === "skill" ? focusFact.id : undefined
                }
                onFocusConsumed={onFocusConsumed}
              />
            </Tabs.Panel>

            <Tabs.Panel value="education">
              <EducationTab
                language={language}
                items={education}
                onReload={load}
                focusFactId={
                  focusFact?.kind === "education" ? focusFact.id : undefined
                }
                onFocusConsumed={onFocusConsumed}
              />
            </Tabs.Panel>

            <Tabs.Panel value="projects">
              <ProjectsTab
                language={language}
                items={projects}
                positions={positions}
                onReload={load}
                focusFactId={
                  focusFact?.kind === "project" ? focusFact.id : undefined
                }
                onFocusConsumed={onFocusConsumed}
              />
            </Tabs.Panel>

            <Tabs.Panel value="certificates">
              <CertificatesTab
                language={language}
                items={certificates}
                onReload={load}
                focusFactId={
                  focusFact?.kind === "certificate" ? focusFact.id : undefined
                }
                onFocusConsumed={onFocusConsumed}
              />
            </Tabs.Panel>

            <Tabs.Panel value="languages">
              <LanguagesTab
                items={languages}
                onReload={load}
                focusFactId={
                  focusFact?.kind === "language" ? focusFact.id : undefined
                }
                onFocusConsumed={onFocusConsumed}
              />
            </Tabs.Panel>
          </Tabs>
        )}
      </Box>
    </Stack>
  );
}
