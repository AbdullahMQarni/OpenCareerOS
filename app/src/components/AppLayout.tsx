import { Box, Group, Stack, Text } from "@mantine/core";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Language } from "../language";
import { useBreakpoint } from "../layout/breakpoints";
import {
  BriefcaseIcon,
  FileTextIcon,
  HomeIcon,
  LayersIcon,
  SendIcon,
  SettingsIcon,
} from "./icons";

function InboxIcon(props: SVGProps<SVGSVGElement>) {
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
      <path d="M4 4h16v16H4z" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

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
  | "inbox"
  | "cvs"
  | "applications"
  | "assistant"
  | "settings";

interface NavItem {
  id: PageId;
  labelKey: string;
  Icon: ComponentType;
}

const navItems: NavItem[] = [
  { id: "home", labelKey: "nav.home", Icon: HomeIcon },
  { id: "experience", labelKey: "nav.experience", Icon: BriefcaseIcon },
  { id: "knowledge", labelKey: "nav.knowledge", Icon: LayersIcon },
  { id: "inbox", labelKey: "nav.inbox", Icon: InboxIcon },
  { id: "cvs", labelKey: "nav.cvs", Icon: FileTextIcon },
  { id: "applications", labelKey: "nav.applications", Icon: SendIcon },
  { id: "assistant", labelKey: "nav.assistant", Icon: AssistantIcon },
  { id: "settings", labelKey: "nav.settings", Icon: SettingsIcon },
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
  inboxBadgeCount?: number;
  children: ReactNode;
}

export function AppLayout({
  activePage,
  onNavigate,
  language,
  onLanguageChange,
  inboxBadgeCount = 0,
  children,
}: AppLayoutProps) {
  const { t } = useTranslation();
  const breakpoint = useBreakpoint();
  const isCompact = breakpoint === "compact";
  const isRail = breakpoint === "medium";
  const bottomScrollRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Partial<Record<PageId, HTMLButtonElement>>>({});

  useEffect(() => {
    if (!isCompact) return;
    const tab = tabButtonRefs.current[activePage];
    const scroller = bottomScrollRef.current;
    if (!tab || !scroller) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    tab.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [activePage, isCompact]);

  const renderNavButton = (
    { id, labelKey, Icon }: NavItem,
    variant: "sidebar" | "tab",
  ) => {
    const label = t(labelKey);
    const isActiveTab = variant === "tab" && activePage === id;
    const badge =
      id === "inbox" && inboxBadgeCount > 0 ? (
        <span className="ocos-nav-badge" aria-hidden>
          {inboxBadgeCount > 99 ? "99+" : inboxBadgeCount}
        </span>
      ) : null;
    const inboxAriaLabel =
      id === "inbox" && inboxBadgeCount > 0
        ? `${label} (${inboxBadgeCount})`
        : label;

    const button =
      variant === "sidebar" ? (
        <button
          key={id}
          type="button"
          className="ocos-nav-btn"
          aria-label={id === "inbox" ? inboxAriaLabel : label}
          title={isRail ? label : undefined}
          aria-current={activePage === id ? "page" : undefined}
          onClick={() => onNavigate(id)}
        >
          <Icon />
          <span className="ocos-nav-btn-label">{label}</span>
          {badge}
        </button>
      ) : (
        <button
          key={id}
          ref={(node) => {
            if (node) {
              tabButtonRefs.current[id] = node;
            } else {
              delete tabButtonRefs.current[id];
            }
          }}
          type="button"
          className="ocos-tab-btn"
          aria-label={
            isActiveTab ? undefined : id === "inbox" ? inboxAriaLabel : label
          }
          aria-current={isActiveTab ? "page" : undefined}
          onClick={() => onNavigate(id)}
        >
          <Icon />
          <span
            className={
              isActiveTab
                ? "ocos-tab-btn-label"
                : "ocos-tab-btn-label ocos-tab-btn-label--hidden"
            }
          >
            {label}
          </span>
          {badge}
        </button>
      );

    return button;
  };

  return (
    <Box className="ocos-app-shell">
      {!isCompact && (
        <aside
          className={
            isRail ? "ocos-sidebar ocos-sidebar--rail" : "ocos-sidebar"
          }
          aria-label={t("nav.primary")}
        >
          <Stack gap="xl" style={{ width: "100%" }}>
            <Group gap={0} px="sm" pt={4} className="ocos-sidebar-wordmark">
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
            <Box className="ocos-sidebar-mark" aria-hidden="true">
              O
            </Box>

            <nav aria-label={t("nav.primary")}>
              <Stack gap={6}>
                {navItems.map((item) => renderNavButton(item, "sidebar"))}
              </Stack>
            </nav>
          </Stack>

          <Stack gap="sm" style={{ width: "100%" }}>
            <LanguageToggle
              language={language}
              onChange={onLanguageChange}
              ariaLabel={t("switchLanguage")}
            />
            <Text
              className="ocos-sidebar-footer-note"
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

      {isCompact && (
        <nav className="ocos-bottom-bar" aria-label={t("nav.primary")}>
          <div className="ocos-bottom-bar-fade">
            <div ref={bottomScrollRef} className="ocos-bottom-bar-scroll">
              {navItems.map((item) => renderNavButton(item, "tab"))}
            </div>
          </div>
        </nav>
      )}
    </Box>
  );
}
