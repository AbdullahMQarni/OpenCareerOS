export type Language = "en" | "ar";

export function resolveLanguage(language: string): Language {
  return language.toLowerCase().split(/[-_]/)[0] === "ar" ? "ar" : "en";
}

export function languageDirection(language: string): "ltr" | "rtl" {
  return resolveLanguage(language) === "ar" ? "rtl" : "ltr";
}
