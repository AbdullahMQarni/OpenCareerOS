import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { resolveLanguage } from "./language";
import ar from "./locales/ar.json";
import en from "./locales/en.json";

export const languageStorageKey = "opencareeros.language";

function initialLanguage() {
  try {
    const saved = localStorage.getItem(languageStorageKey);
    if (saved === "ar" || saved === "en") return saved;
  } catch {
    // The app still works when webview storage is unavailable.
  }
  return resolveLanguage(navigator.language);
}

await i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: initialLanguage(),
  fallbackLng: "en",
  supportedLngs: ["en", "ar"],
  interpolation: { escapeValue: false },
});

export default i18n;
