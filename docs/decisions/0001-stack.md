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

## Data model amendments (from debate)

- UUIDv7 primary keys + `updated_at` + `deleted_at` tombstones from day 1 (future sync).
- CV item overrides as partial patch (`overrides_json`), not single `override_text`.
- Submitted applications store an immutable CV snapshot.
- Claims may cite multiple facts.
- JSON export carries `schema_version`.

## MVP order (changed from issues)

Spike → scaffold + schema → minimal facts editor → one CV template + PDF export → JSON export/import → **minimal job tracker** (company, role, URL, status, dates, next action, CV snapshot) → richer KB / templates / mobile polish → AI.

User templates: "drop .typ in folder" becomes an import action on mobile; arbitrary imports deferred.
