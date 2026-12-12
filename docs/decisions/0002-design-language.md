# 0002 — Design language «دفّة»

Date: 2026-12-12 · Status: accepted

## Context

The scaffold UI had no design language. Four directions were explored on a canvas (editorial calm, pro dashboard, soft & friendly, Arabic bold). The owner liked **Arabic bold** for presentation and **soft & friendly** for viewing data, and wants the product aimed at Arab users first.

## Decision

Adopt the blend described in [../design-system.md](../design-system.md):

- Bold presentation: Noto Kufi Arabic display type, ink (#14120F) hero and sidebar, a single saffron (#E2A524) action color.
- Soft data: cream ground, white 22px-radius cards, tinted stat cards, pills.
- Arabic first: Eastern Arabic digits by default (switchable), Hijri + Gregorian dates, Arabic CV as default, local naming; English fully supported with the same identity.
- Fonts bundled locally (offline-first); IBM Plex Sans Arabic shared by UI and CV PDFs.
- Arabic name and wordmark «دفّة.» ("the helm") alongside the OpenCareerOS name. It carries the "OS" idea: the user steers their own career. Chosen over «مسيرة» (too generic) and «مسار» (crowded). Written «دفة» without shadda where diacritics are stripped (e.g. PDFs).

## Consequences

- All new screens use the tokens and components in the design system; no ad-hoc colors.
- Mantine theme in `app/src/theme.ts` is the single source of UI tokens.
- Dark mode is out of scope until designed.
