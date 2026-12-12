import type { Language } from "./language";

export interface FormatOptions {
  westernDigits?: boolean;
  useGrouping?: boolean;
}

function numberLocale(lang: Language, options?: FormatOptions): string {
  if (lang === "ar") {
    return options?.westernDigits ? "ar-SA-u-nu-latn" : "ar-SA";
  }
  return "en-US";
}

export function formatNumber(
  n: number,
  lang: Language,
  options?: FormatOptions,
): string {
  return new Intl.NumberFormat(numberLocale(lang, options), {
    useGrouping: options?.useGrouping ?? true,
  }).format(n);
}

export function formatPercent(
  n: number,
  lang: Language,
  options?: FormatOptions,
): string {
  return new Intl.NumberFormat(numberLocale(lang, options), {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(n / 100);
}

export function formatHijriAndGregorian(
  date: Date,
  lang: Language,
  options?: FormatOptions,
): string {
  const hijriLocale =
    lang === "ar"
      ? options?.westernDigits
        ? "ar-SA-u-ca-islamic-umalqura-nu-latn"
        : "ar-SA-u-ca-islamic-umalqura"
      : "en-u-ca-islamic-umalqura";

  const gregorianLocale =
    lang === "ar"
      ? options?.westernDigits
        ? "ar-SA-u-nu-latn"
        : "ar-SA"
      : "en-US";

  const hijri = new Intl.DateTimeFormat(hijriLocale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  const gregorian = new Intl.DateTimeFormat(gregorianLocale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  return `${hijri} · ${gregorian}`;
}

export function greeting(date: Date, lang: Language): string {
  const isMorning = date.getHours() < 12;
  if (lang === "ar") {
    return isMorning ? "صباح الخير" : "مساء الخير";
  }
  return isMorning ? "Good morning" : "Good evening";
}

export function yearOf(
  isoDate: string | null | undefined,
  lang: Language,
  options?: FormatOptions,
): string {
  if (!isoDate) return "";
  const match = /^(\d{4})/.exec(isoDate.trim());
  if (!match) return "";
  const year = Number(match[1]);
  return formatNumber(year, lang, { ...options, useGrouping: false });
}

export function formatYearMonth(
  isoDate: string | null | undefined,
  lang: Language,
  options?: FormatOptions,
): string {
  if (!isoDate) return "";
  const trimmed = isoDate.trim();
  const match = /^(\d{4})(?:-(\d{2}))?/.exec(trimmed);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : null;

  if (!month || month < 1 || month > 12) {
    return yearOf(trimmed, lang, options);
  }

  const date = new Date(Date.UTC(year, month - 1, 15));
  const locale = numberLocale(lang, options);
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
