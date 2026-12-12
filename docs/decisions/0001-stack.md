# 0001 — Stack for desktop + mobile

Date: 2026-12-12 · Status: provisional until spike #3 passes

Debated by Claude (orchestrator), Codex `gpt-6-astra`, and Antigravity `Gemini 4 Hydrogen (High)`.

## Decision

| Area | Choice | Consensus |
|---|---|---|
| Shell | Tauri 2 (React + TypeScript + Vite) — Windows/macOS/Linux/Android/iOS | all |
| Core | Independent Rust domain crate, Tauri-agnostic | all |
| DB | `rusqlite` (`bundled`) + `rusqlite_migration`, SQL only in Rust, typed commands | all |
| PDF | Embedded `typst` + `typst-pdf`; preview via `typst-render`/`typst-svg`; bundled fonts | all, gated |
| UI kit | Mantine (`core`, `form`, `hooks`) + `DirectionProvider` | Codex; agy preferred shadcn — Claude broke tie for fewer moving parts |

## Gates (falsify before locking)

1. **Arabic text extraction** from Typst PDFs must be correct (typst/typst#4225). Failure blocks Typst.
2. Warm preview < 500 ms.
3. Android build on Windows with `rusqlite` bundled + PDF share. iOS needs macOS (CI or Mac) — not a local promise.

## Spike #3 result (2026-12-12) — Typst locked, with gate

Evidence: `spikes/typst-pdf/` (typst 0.15.1). Warm compile ~1 ms, compile+PDF+PNG ~35 ms. Visual Arabic correct.
Text extraction (Poppler): **with harakat** Arabic letters/marks are duplicated and reordered (typst/typst#4225) — no font/lang mitigation fixed it. **Without harakat** 11/12 phrases extract exactly. Control: Edge print-to-PDF also shuffles marks and reverses `2021–2024`, so webview printing is not better.

Decision (Claude + Codex `gpt-6-astra`): keep Typst behind a replaceable renderer.
- Default export strips U+064B–U+0652 and U+0670 (shadda included) from **all rendered text, template literals too**. Stored facts keep originals.
- Per-CV `preserve_diacritics` toggle, labelled as hurting ATS extraction.
- CI gate before release: AR/EN fixtures (each mark, stacked marks, lam-alef, mixed runs, 2 pages, multiple jobs), 100% match vs. independently written expected text in pinned Poppler **and** PDF.js, asserting order and employer–title–date association, not just substrings. Failure → investigate an ActualText patch to Typst.

## Data model amendments (from debate)

- UUIDv7 primary keys + `updated_at` + `deleted_at` tombstones from day 1 (future sync).
- CV item overrides as partial patch (`overrides_json`), not single `override_text`.
- Submitted applications store an immutable CV snapshot.
- Claims may cite multiple facts.
- JSON export carries `schema_version`.

## MVP order (changed from issues)

Spike → scaffold + schema → minimal facts editor → one CV template + PDF export → JSON export/import → **minimal job tracker** (company, role, URL, status, dates, next action, CV snapshot) → richer KB / templates / mobile polish → AI.

User templates: "drop .typ in folder" becomes an import action on mobile; arbitrary imports deferred.
