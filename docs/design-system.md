# OpenCareerOS Design System — «مسيرة»

Status: **approved** 2026-12-12 · Reference canvas: direction «هـ — المزيج» (Blend), desktop + mobile.
Decision record: [decisions/0002-design-language.md](decisions/0002-design-language.md).

## 1. Idea

**Bold presentation, soft data, Arabic first.**

- From *Arabic Bold*: wide Kufi headlines, a dark ink hero/sidebar, one saffron action color. This is how the app *presents* — confident, distinctive, Arab.
- From *Soft & Friendly*: cream ground, white rounded cards, gently tinted status cards, pills. This is how the app *shows data* — calm, readable, comfortable for daily use.
- **Arabic first**: the default user is an Arab professional. Arabic UI, RTL, Eastern Arabic digits, Hijri + Gregorian dates, local cities and titles, Arabic CV as default. English is fully supported with the same identity — never a second-class skin, never the other way around.

Wordmark: **مسيرة.** (Kufi 900, saffron period). Product name in Latin contexts: OpenCareerOS.

## 2. Color tokens

Light theme only for v1. Dark mode: later, do not improvise one.

| Token | Hex | Use |
|---|---|---|
| `ink` | `#14120F` | Hero band, sidebar, primary text, active mobile tab |
| `ink-raised` | `#2A2620` | Controls on dark surfaces (segmented toggle) |
| `on-ink` | `#F2EBDD` | Text on ink |
| `on-ink-muted` | `#CFC6B5` | Secondary text on ink |
| `on-ink-subtle` | `#A69D8C` | Tertiary text on ink (≥ 6:1) |
| `cream` | `#F5EDE0` | App ground; tag background on white |
| `sand` | `#E6DCCB` | Dividers, input borders, bottom-bar edge |
| `paper` | `#FFFFFF` | Cards, inputs, bottom bar |
| `text` | `#14120F` | Body text on cream/paper |
| `text-muted` | `#5A544A` | Meta text (dates, org, counts) |
| `saffron` | `#E2A524` | **Primary action only**: main button, active sidebar item, wordmark dot, progress fill on dark |
| `saffron-ink` | `#8A5A00` | Saffron as *text* on light (years, links, focus ring) |
| `saffron-tint` / `saffron-tint-text` | `#FBE3B4` / `#6B4A08` | Goal / progress stat card |
| `sage-tint` / `sage-tint-text` | `#DDEBDF` / `#2F5A3C` | Positive: complete, used in CV, verified |
| `coral-tint` / `coral-tint-text` | `#FBDCD2` / `#8A2E16` | Attention: missing data, unsupported claim |
| `danger` | `#B23A1E` | Destructive buttons, error text |

Rules:
- Text on saffron is always `ink` (never white).
- Saffron appears **once or twice per screen**. Status uses tints, not saffron.
- Tints carry meaning by text + label, never color alone.
- All text ≥ 4.5:1 (checked pairs above).

## 3. Typography

| Role | Arabic | English | Size / weight / line-height |
|---|---|---|---|
| Display (hero H1) | Noto Kufi Arabic | IBM Plex Sans | 60 / 900 / 1.2 desktop · 38 / 900 / 1.3 mobile |
| H2 section | Noto Kufi Arabic | IBM Plex Sans | 24 / 800 / 1.3 |
| H3 card title | Noto Kufi Arabic | IBM Plex Sans | 19 / 800 / 1.4 (17 mobile) |
| Stat number | Noto Kufi Arabic | IBM Plex Sans | 34 / 900 / 1.2 (26 mobile) |
| Body | IBM Plex Sans Arabic | IBM Plex Sans | 15 / 400 / 1.8 (EN 1.6) |
| Secondary | IBM Plex Sans Arabic | IBM Plex Sans | 14 / 400 |
| Caption | IBM Plex Sans Arabic | IBM Plex Sans | 13 / 400 |
| Tag | IBM Plex Sans Arabic | IBM Plex Sans | 12 / 500 |
| Button | Noto Kufi Arabic | IBM Plex Sans | 15 / 600 |

- Fonts are **bundled** (`@fontsource/*`), never loaded from a CDN — the app is offline-first.
- IBM Plex Sans Arabic is also the CV PDF body font: the app and the CV look like one product.
- No letter-spacing on Arabic. No italics in Arabic.
- English headings use IBM Plex Sans 700 (Kufi's Latin is not used for English UI).

## 4. Numbers and dates (Arabic first)

- Arabic UI shows **Eastern Arabic digits** (٠١٢٣٤٥٦٧٨٩) via `Intl.NumberFormat('ar-SA')`. A setting switches to Western digits (`ar-SA-u-nu-latn`). English UI uses Western digits.
- Dates show **Hijri (Umm al-Qura) + Gregorian** in greetings and headers: `Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura')`. Records (job dates) use Gregorian month/year only.
- Percent: `٨٢٪` in Arabic, `82%` in English.
- Mixed runs (company names, emails, URLs) are wrapped with `dir="auto"` / `<bdi>` so they never flip.
- **CV PDFs** pick digits per CV (default Western digits, for ATS robustness) and strip harakat by default (ADR 0001).

## 5. Spacing, radius, elevation

- Spacing scale (px): 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48. Page gutter 20 desktop, 16 mobile. Card padding 20–22 desktop, 16–18 mobile.
- Radius: input 12 · nav item 14 · button 16 · card 22 · hero 28 · pill 999.
- Elevation: **flat**. Cards are white on cream with no shadow. Inputs get a 1px `sand` border. The only shadow is the mobile bottom bar edge (`0 -1px 0 sand`).
- Layout uses CSS logical properties only (`margin-inline-start`, `padding-inline`, `inset-inline-end`). Directional icons (arrows, chevrons) mirror in RTL.

## 6. Components

**App shell (desktop ≥ 768px)** — dark `ink` sidebar 220px on the inline-start side (right in Arabic): wordmark, nav items (radius 14, active = saffron background + ink Kufi 600), language segmented toggle (عربي | EN) and "بياناتك على جهازك فقط" at the bottom. Content on cream, gutter 20.

**App shell (mobile < 768px)** — no sidebar. Hero at top with bottom corners 28. White bottom tab bar (4 tabs, radius 24 top corners, active = ink pill with on-ink text), tabs ≥ 44px tall.

**Hero band** — `ink` background, radius 28, padding 30×36. Line 1: greeting by time (صباح الخير before 12:00, مساء الخير after) + name + Hijri and Gregorian date, `on-ink-muted` 14. Line 2: page headline in Display. Primary button on the inline-end side. One hero per screen, at the top.

**Stat card** — tinted background (saffron-tint for goals, sage-tint for completeness/positive, white for neutral info), radius 22. Label 14 in tint text, number in Stat style, optional 8px progress bar (track `#FFF6E3`, fill `ink`).

**Record card** (positions, education, projects…) — white, radius 22, grid `74px 1fr`: start year in Kufi 900 26px `saffron-ink`; title H3; meta line `text-muted` 14 ("Digital Age · الرياض · حتى الآن"); optional one-line description body 14; tags row.

**Tag / pill** — radius 999, 12/500, padding 4×10. Neutral = cream bg; positive = sage tint; attention = coral tint.

**Buttons** — Primary: saffron bg, ink text, Kufi 600 15, radius 16, min-height 48. Secondary: transparent, 1px ink border, ink text. Destructive: danger text, coral-tint background on hover. Icon-only buttons need `aria-label`.

**Inputs** — paper bg, 1px sand border, radius 12, min-height 44, `dir="auto"` on all free-text fields, label above (14/500), error text `danger` 13 below.

**Segmented toggle** (language, digits) — on dark: `ink-raised` track, active `on-ink` pill with ink text.

**Empty states** — a Kufi H3 sentence + one body line + primary button. Warm, short, Arabic first ("ابدأ بأول خبرة — نكملها مع بعض").

## 7. Voice

- Modern Standard Arabic, warm and direct, second person singular ("خبراتك", "سيرتك").
- Short labels. Verbs on buttons ("أضف خبرة", "صدّر سيرتك").
- Encourage without exaggeration; never invent praise or numbers.
- Privacy reminders are calm facts ("بياناتك على جهازك فقط"), not warnings.

## 8. Accessibility

- Contrast ≥ 4.5:1 for text (3:1 for ≥ 24px bold). Pairs in §2 pass.
- Touch targets ≥ 44px. Focus ring: 2px `saffron-ink` outline, offset 2px, never removed.
- Real `<button>`, `<a>`, `<label>`; screen-reader text for icon buttons; `lang` and `dir` set on `<html>` on every language switch.

## 9. Implementation map

| Token / rule | Where |
|---|---|
| Colors, radius, spacing, fonts | `app/src/theme.ts` (Mantine `createTheme`) + CSS variables `--ocos-*` |
| Fonts | `@fontsource/noto-kufi-arabic`, `@fontsource/ibm-plex-sans-arabic`, `@fontsource/ibm-plex-sans` |
| Digits / dates | `app/src/format.ts` (`formatNumber`, `formatHijri`, `greeting`) + tests |
| Shell, hero, stat/record cards | `app/src/components/` |
| PDF typography | `crates/career-pdf` templates use the same fonts and saffron-ink for section labels |
