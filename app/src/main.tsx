import "@fontsource/noto-kufi-arabic/600.css";
import "@fontsource/noto-kufi-arabic/800.css";
import "@fontsource/noto-kufi-arabic/900.css";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@mantine/core/styles.css";
import "./theme.css";

import { DirectionProvider, MantineProvider } from "@mantine/core";
import { StrictMode, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import App from "./App";
import i18n from "./i18n";
import { languageDirection, resolveLanguage } from "./language";
import { createAppTheme } from "./theme";

document.documentElement.lang = resolveLanguage(i18n.language);
document.documentElement.dir = languageDirection(i18n.language);
document.title = i18n.t("appName");

function Root() {
  const { i18n: i18nInstance } = useTranslation();
  const language = resolveLanguage(i18nInstance.language);
  const theme = useMemo(() => createAppTheme(language), [language]);

  return (
    <DirectionProvider initialDirection={languageDirection(language)}>
      <MantineProvider theme={theme}>
        <App />
      </MantineProvider>
    </DirectionProvider>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
