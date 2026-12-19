# 0005 — Rich assistant output (blocks, not just text)

Status: accepted 2026-12-19 (owner request: results must take the shape of what they are — a table when
it is a table, a chart when it is a chart — and be useful beyond text).

## Decision

1. The assistant's answer is a **list of typed blocks**, rendered by our own React components. The model
   never produces HTML. Anything that is not a valid block falls back to plain text.
2. **Block types (v1):** `text` (safe markdown subset: paragraphs, bold/italic, lists, headings, inline
   code, tables), `table`, `chart` (`bar` | `line` | `pie`), `stats` (KPI tiles), `timeline`, `checklist`,
   `callout` (info | warning | success), `compare` (before/after, e.g. CV bullets), `evidence` (fact ids
   shown as chips that open the fact), `actions` (buttons that start a *confirmable* action or navigation;
   never auto-run).
3. **Transport.** With tool calling (ADR 0004) the model calls a presentation tool per block. Without
   it, the model emits fenced blocks ` ```ocos-block {json} ``` ` inside its text; the parser extracts
   them, validates against the schema, and renders the rest as text. Same schema either way.
4. **Truth for numbers.** A chart/table/stats block may reference tool results (`data_ref`) so the
   numbers come from the app's data, not from the model's memory. Blocks that carry model-supplied numbers
   show a small "numbers provided by the model" badge.
5. **Safety.** No raw HTML, no remote images, no auto-fetched links; links render as text and open
   externally only after an explicit click that shows the host. Strict size limits (rows, series, points,
   text length); unknown fields are ignored; every block is validated in TypeScript (and in Rust when
   produced by tools).
6. **Usefulness extras:** copy table as Markdown/CSV, charts as accessible SVG with a data table fallback
   (screen readers), RTL-aware layout (axes, legends, table alignment), Arabic and English labels.

## Out of scope for v1

Image generation, file attachments, interactive forms inside messages, charts beyond the three kinds.
