import { Box, Group, Stack, Text } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { useTranslation } from "react-i18next";
import type { Language } from "../language";
import {
  BriefcaseIcon,
  FileTextIcon,
  HomeIcon,
  LayersIcon,
  SendIcon,
  SettingsIcon,
} from "./icons";

function AssistantIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M7.5 19.5 5.5 21v-4a9 9 0 1 1 3.3-3.1" />
    </svg>
  );
}

export type PageId =
  | "home"
  | "experience"
  | "knowledge"
  | "cvs"
  | "applications"
  | "assistant"
  | "settings";

interface NavItem {
  id: PageId;
  labelKey: string;
  Icon: ComponentType;
}

const desktopNavItems: NavItem[] = [
  { id: "home", labelKey: "nav.home", Icon: HomeIcon },
  { id: "experience", labelKey: "nav.experience", Icon: BriefcaseIcon },
  { id: "knowledge", labelKey: "nav.knowledge", Icon: LayersIcon },
  { id: "cvs", labelKey: "nav.cvs", Icon: FileTextIcon },
  { id: "applications", labelKey: "nav.applications", Icon: SendIcon },
  { id: "assistant", labelKey: "nav.assistant", Icon: AssistantIcon },
  { id: "settings", labelKey: "nav.settings", Icon: SettingsIcon },
];

const mobileNavItems: NavItem[] = [
  { id: "home", labelKey: "nav.home", Icon: HomeIcon },
  { id: "experience", labelKey: "nav.experience", Icon: BriefcaseIcon },
  { id: "cvs", labelKey: "nav.cvs", Icon: FileTextIcon },
  { id: "applications", labelKey: "nav.applications", Icon: SendIcon },
];

export interface LanguageToggleProps {
  language: Language;
  onChange: (lang: Language) => void;
  ariaLabel: string;
}

export function LanguageToggle({
  language,
  onChange,
  ariaLabel,
}: LanguageToggleProps) {
  return (
    <Box role="group" aria-label={ariaLabel} className="ocos-segmented">
      <button
        type="button"
        className="ocos-segmented-btn"
        aria-pressed={language === "ar"}
        onClick={() => onChange("ar")}
      >
        عربي
      </button>
      <button
        type="button"
        className="ocos-segmented-btn"
        aria-pressed={language === "en"}
        onClick={() => onChange("en")}
      >
        EN
      </button>
    </Box>
  );
}

export interface AppLayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  children: ReactNode;
}

export function AppLayout({
  activePage,
  onNavigate,
  language,
  onLanguageChange,
  children,
}: AppLayoutProps) {
  const { t } = useTranslation();
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  return (
    <Box className="ocos-app-shell">
      {isDesktop && (
        <aside className="ocos-sidebar" aria-label={t("nav.primary")}>
          <Stack gap="xl">
            <Group gap={0} px="sm" pt={4}>
              <Text
                component="span"
                style={{
                  fontFamily: "var(--mantine-font-family-headings)",
                  fontSize: "26px",
                  fontWeight: 900,
                  lineHeight: 1.2,
                  color: "var(--ocos-on-ink)",
                }}
              >
                {t("wordmark")}
              </Text>
              <Text
                component="span"
                style={{
                  fontFamily: "var(--mantine-font-family-headings)",
                  fontSize: "26px",
                  fontWeight: 900,
                  lineHeight: 1.2,
                  color: "var(--ocos-saffron)",
                }}
              >
                .
              </Text>
            </Group>

            <nav aria-label={t("nav.primary")}>
              <Stack gap={6}>
                {desktopNavItems.map(({ id, labelKey, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className="ocos-nav-btn"
                    aria-current={activePage === id ? "page" : undefined}
                    onClick={() => onNavigate(id)}
                  >
                    <Icon />
                    <span>{t(labelKey)}</span>
                  </button>
                ))}
              </Stack>
            </nav>
          </Stack>

          <Stack gap="sm">
            <LanguageToggle
              language={language}
              onChange={onLanguageChange}
              ariaLabel={t("switchLanguage")}
            />
            <Text
              style={{
                fontSize: "12px",
                lineHeight: 1.5,
                color: "var(--ocos-on-ink-subtle)",
                textAlign: "center",
              }}
            >
              {t("privacyNote")}
            </Text>
          </Stack>
        </aside>
      )}

      <main className="ocos-main">
        <div className="ocos-main-inner">{children}</div>
      </main>

      {!isDesktop && (
        <nav className="ocos-bottom-bar" aria-label={t("nav.primary")}>
          {mobileNavItems.map(({ id, labelKey, Icon }) => (
            <button
              key={id}
              type="button"
              className="ocos-tab-btn"
              aria-current={activePage === id ? "page" : undefined}
              onClick={() => onNavigate(id)}
            >
              <Icon />
              <span>{t(labelKey)}</span>
            </button>
          ))}
        </nav>
      )}
    </Box>
  );
}
