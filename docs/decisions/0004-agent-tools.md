# 0004 — Agent tool layer (the chat becomes an agent)

Status: accepted with changes 2026-12-19 (see "Review outcome" and "Product shape") (owner request: "the chat should be able to perform any action the app has,
including features we add later"). Builds on 0003.

## Goal

The Assistant page is not just a chat: through conversation the user can make the app do anything it can
do, and every future feature becomes available to the agent by registering a tool, with no agent-specific
rewrite. The same tool layer is later exposed over MCP (issue #12), so there is one definition of every
action, its schema, its risk and its audit trail.

## Decisions

1. **Tool registry crate `career-tools`** (no Tauri, no HTTP). A tool is
   `{ name, description, input_schema (JSON Schema), risk, handler(&Db, args) -> ToolOutput }`.
   Handlers only use `career-core`. A feature adds tools by registering them in one place
   (`ToolRegistry::builtin()`), plus an i18n label for the confirmation card. A test asserts every
   registered tool has a schema, a risk class, a label and a doc line.
2. **Risk classes.** `read` (auto), `write` (changes workspace data: applications, notes, CV drafts…),
   `destructive` (deletes). Policy, user-configurable in Settings: default = confirm every `write` and
   `destructive` call with a card showing the exact arguments (and a before/after for updates);
   "auto-approve writes" is an opt-in setting; `destructive` always confirms.
3. **Facts are special.** Tools that would create or edit career facts (positions, achievements, skills…)
   create **proposals/drafts** with provenance, never verified facts; the user approves them in an Inbox
   (see #12). The agent can never mark a fact verified.
4. **Never reachable by tools:** API keys and the secret store, settings, backup/restore, updater, file
   system paths, raw SQL, anything outside `career-core` domain operations.
5. **Agent loop** lives in `career-ai`: `LlmClient::complete_with_tools(turns, tools) -> {text, tool_calls}`
   per provider (OpenAI/custom/local `tools`, Anthropic `tool_use`, Gemini `functionDeclarations`).
   The loop runs at most N=8 tool rounds per user message, feeds tool results back wrapped as untrusted
   data, and **pauses** when a call needs confirmation: the command returns the pending calls to the UI;
   the UI resumes with approve/deny per call. Providers/endpoints without tool support get a capability
   flag and fall back to plain chat with an explanation.
6. **UI actions.** Some actions are interface-level (open a page, show a CV preview, start a PDF export
   which needs a save dialog). Tools may return a `ui_action` the frontend executes after confirmation.
7. **Audit + undo.** Every executed tool call is recorded (`agent_actions`: tool, args, result summary,
   before-state for writes, time, source = `app-agent` | `mcp:<client>`); the UI shows "what the agent did"
   with one-click undo for write tools that have a recorded inverse.
8. **Prompt-injection posture.** Job ads, pasted text, imported documents and tool outputs are data. The
   system prompt says so; more importantly the policy above does not depend on the model obeying it:
   risky calls need user confirmation and the tool set cannot touch secrets or system settings.
9. **Streaming** (events) and **conversation persistence** come after the loop works; the loop returns
   structured steps so the UI can render tool calls inline as cards.

## First tools (slice 3)

`search_facts`, `get_fact`, `list_applications`, `get_application`, `create_application`,
`update_application_status`, `add_application_note`, `list_cvs`, `get_cv`, `open_page` (ui_action),
`preview_cv` (ui_action). Fact-creating tools wait for the draft/verified model.

## Open questions for review

- Is confirm-every-write the right default for a solo, personal-use app, or too noisy?
- Where should the agent loop's state live across the confirmation pause (frontend holds transcript vs
  backend session id)?
- Undo for updates: snapshot of the row vs inverse operation per tool?

## Review outcome (read-only review by a second model, 2026-12-19)

Accepted changes to the decisions above:

- Registry stays small and static; UI and tools share the same `career-core` operations; a new app
  action must register a tool **or document why not** (a metadata test cannot prove coverage). Arguments
  are validated at runtime.
- Confirm every write by default; **no global "auto-approve writes" in v1** (later: narrowly scoped
  per-session approvals). Cards show resolved record names and the real change, not raw JSON.
- Permanently forbidden: secret retrieval, raw SQL, arbitrary file access. Settings/backup/export are
  *deferred*, later reachable only through constrained operations or a human handoff. Key entry never
  passes through the model.
- Provider transport stays in `career-ai`; tool execution is injected. The turn type is ordered content
  blocks with call ids, opaque provider continuation state, usage and finish reason (Anthropic block
  order, Gemini signed parts/call ids are preserved).
- Backend holds the session (transcript, pending immutable calls, approvals, remaining budgets) in
  memory; resume accepts decisions only; duplicates return the recorded result; restart cancels.
- UI actions are an allow-listed enum with validated ids; navigation/preview need no confirmation;
  export needs a save dialog and reports completion/cancellation back.
- Audit entry, mutation and receipt commit atomically; undo restores affected fields from a row
  snapshot only if nothing changed since, and is itself audited.
- Concurrency: integer `revision` per row and compare-and-update (second-precision `updated_at` is not a
  version); stale approvals are re-confirmed; never hold the DB mutex across network or confirmation.
- Budgets: 8 rounds plus caps on calls, tokens, output size and elapsed time across resumes; show tokens
  and estimated spend ("unknown" when pricing is unknown). Capability is probed per endpoint/model
  without career data; never execute JSON pulled out of ordinary chat text.
- Defer token streaming and durable history; ship progress, cancellation and a completed-actions list.
- Tests use a scripted fake LLM (multi-call order, deny/resume, duplicate approval, malformed args,
  injection, budget exhaustion, provider failure after commit, UI-edit/undo conflicts).

## Product shape: a career chief of staff, not a chatbot

Value ranking for a job seeker (what would they pay for): (1) turn a job ad into a submit-ready,
evidence-backed CV and a tracked application in minutes; (2) never lose track of a search (what needs
action today); (3) get better source material by being *interviewed* about their work; (4) interview prep
and messages grounded in their own facts. The agent is built around four **playbooks** (bundled skills,
see #12) — a playbook is a prompt + an allow-list of tools + a result card layout:

| Playbook | Input → output | Tools it needs |
|---|---|---|
| **Apply** | job ad (paste/URL text) → requirements, relevance map, tailored CV draft with per-claim evidence, application created and linked | search_facts, create_application, create_cv_draft, validate_claims |
| **Follow-through** | "what's next?" → today's brief: stale applications, follow-ups due, interviews, suggested next actions | list_applications, update_application_status, add_application_note |
| **Capture** | "interview me about <position>" → STAR-style questions, measurable achievements proposed as draft facts | search_facts, propose_fact (needs draft model) |
| **Prepare** | application → likely questions, stories mapped to facts, gaps to address | get_application, search_facts |

Design rules: structured result cards (relevance map, bullet diffs, evidence chips, status board)
instead of walls of text; every generated claim shows its evidence and is accepted individually; the
agent states a short plan before multi-step work; Arabic and English are first-class (tailoring may
translate wording but never dates, names or numbers); the user always sees what leaves the device.

## Delivery order

1. **v0.7.0** — Assistant chat page + optional career context (in progress, #14); responsive layout (#13).
2. **v0.8.0** — agent loop on one tested provider path with `list_applications`, `get_application`,
   `search_facts` (reads), `create_application`, `update_application_status` (writes): confirmation,
   audit, guarded undo, budgets, progress/cancel. Proves the machinery on low-risk data.
3. **v0.9.0** — **Apply** playbook: relevance map, CV draft with claim-level evidence and validator,
   revisions for safe concurrent edits. This is the Phase 2 acceptance scenario.
4. **v0.10.0** — Follow-through brief + Prepare; more providers' tool paths.
5. After the draft/verified fact model (#12): Capture interviews, MCP server over the same registry.

Riskiest assumption: users' recorded facts are rich enough to tailor from — hence Capture follows soon
after Apply. Success measures: minutes from job ad to accepted CV draft; share of generated claims
accepted unchanged; applications tracked per active week.
