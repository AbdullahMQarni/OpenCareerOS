import "@mantine/core/styles.css";
import { DirectionProvider, MantineProvider } from "@mantine/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import i18n from "./i18n";
import { languageDirection } from "./language";

document.documentElement.lang = i18n.language;
document.documentElement.dir = languageDirection(i18n.language);
document.title = i18n.t("appName");

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    <DirectionProvider initialDirection={languageDirection(i18n.language)}>
      <MantineProvider>
        <App />
      </MantineProvider>
    </DirectionProvider>
  </StrictMode>,
);
