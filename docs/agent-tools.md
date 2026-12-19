# Adding tools and playbooks

Developer guide for the assistant’s tool layer (`career-tools`) and playbooks.
For the user-facing behaviour see [docs/assistant.md](assistant.md) and
[docs/assistant.ar.md](assistant.ar.md). Design decisions:
[ADR 0004 — agent tools](decisions/0004-agent-tools.md),
[ADR 0006 — memory and skills](decisions/0006-agent-learning.md),
[ADR 0005 — rich output](decisions/0005-rich-output.md).

## Where things live

| Path | Role |
|---|---|
| `crates/career-tools/src/lib.rs` | `Tool`, `Risk`, `ToolRegistry::builtin()`, JSON-schema validation, `describe_pending`, `execute_with_skills`, `UndoRecord`, `undo()`, audit record creation. |
| `crates/career-tools/src/bundle.rs` | Additional tools (`get_fact`, `propose_fact`, CV/application tools, UI actions), per-tool pending descriptions, `confirmation_state`. |
| `crates/career-tools/src/blocks.rs` | Tool-produced rich blocks (`ToolBlock`) and `stats_blocks`. |
| `crates/career-tools/src/playbooks.rs` | Bundled playbooks, skill file parsing/validation, user/proposed skill listing, skill approval. |
| `crates/career-tools/playbooks/*.md` | Bundled playbooks compiled into the binary with `include_str!`. |
| `crates/career-tools/src/tests.rs` | Registry metadata/validation tests, handler, undo, audit rollback, blocks, confirmation-snapshot tests. |
| `app/src-tauri/src/agent.rs` | Resumable agent sessions, budgets, tool loop, pending confirmations, `agent_send` / `agent_decide` / `agent_undo` commands, system prompt. |
| `app/src-tauri/src/agent/tests.rs` | Loop tests with a scripted fake LLM. |
| `app/src-tauri/src/lib.rs` | Tauri commands: memory, playbooks, skills, Inbox, claims. |
| `app/src/agent.ts` | Frontend reducers for turns, pending calls, decisions, usage line. |
| `app/src/pages/AssistantPage.tsx` | Chat UI, context mode, playbook chips (`PLAYBOOK_CHIPS`), Apply dialog, memory undo wiring. |
| `app/src/pages/agentDisplay.tsx` | Tool cards, confirmation panel, block rendering, action log. |
| `app/src/richOutput/schema.ts` | TypeScript block schema and limits (table, chart, stats, timeline, checklist, callout, compare, evidence, actions). |

The registry is static and small by design. It has **17 tools** today:
9 `read`, 8 `write`, 0 `destructive`.

| Tool | Risk | Registered in |
|---|---|---|
| `list_applications`, `get_application`, `search_facts`, `create_application`, `update_application_status`, `remember`, `propose_skill` | read / write | `lib.rs` |
| `get_fact`, `propose_fact`, `list_cvs`, `get_cv`, `application_stats`, `create_cv_draft`, `link_cv_to_application`, `add_application_note`, `open_page`, `preview_cv` | read / write | `bundle.rs` (`bundle::tools()`) |

## Adding a tool

A feature becomes available to the assistant by registering one tool and
implementing its handler over `career-core`. Do not add agent-specific logic
to the feature; the tool should call the same domain operation the rest of the
app uses.

### 1. Pick the name and risk class

- **Name:** `snake_case`, stable (it is stored in audit rows and in skill
  front matter).
- **`Risk::Read`** — runs automatically, no confirmation. Only for operations
  that do not change workspace data. Navigation/preview counts as read.
- **`Risk::Write`** — changes workspace data (applications, notes, CV drafts,
  links, facts as drafts, memory, skills). Always pauses for confirmation.
- **`Risk::Destructive`** — deletes. Always requires the explicit delete
  confirmation even under “Approve all”. No destructive tool is registered in
  v1; if you add one, test both the single-call and the “Approve all” paths.

Never reachable by tools (ADR 0004): API keys and the secret store, settings,
backup/restore, updater, file-system paths, raw SQL, or anything outside
`career-core` domain operations. Handlers must not take a `Path`, open files,
or format SQL.

### 2. Registry entry

Add the tool in `ToolRegistry::builtin()` (or in `bundle::tools()`, which
`builtin()` appends). A tool is:

```rust
Tool {
    name: "add_certificate_draft",              // stable snake_case id
    description: "Propose a certificate draft after user confirmation.", // one sentence ending in '.'
    input_schema: schema(                       // helpers in lib.rs
        json!({
            "name": string(500),
            "issuer": string(500),
            "issued_on": string(40)
        }),
        &["name"],
    ),
    risk: Risk::Write,
    label_key: "agent.add_certificate_draft",   // i18n key for cards and audit rows
}
```

`ToolRegistry::builtin()` is asserted by `registry_metadata_and_validation`
in `crates/career-tools/src/tests.rs` to have the expected length, a
non-empty schema, a non-empty `label_key`, a description ending in `.`, and a
valid risk class. Update the count assertion when you add a tool.

#### Supported input-schema subset

`ToolRegistry::validate` implements a small JSON-schema subset. Stick to it:

- `type`: `"object"`, `"string"`, `"integer"`, `"boolean"`, `"array"`,
  `"null"`, or an array of types (e.g. `["string", "null"]` for optional
  nullable fields). Numbers other than integers are not a supported type.
- `enum` (values compared with the parsed JSON value)
- `minLength` / `maxLength` on strings — counted in **characters**, not bytes
- `minimum` / `maximum` on integers
- `properties`, `required`
- `additionalProperties: false` — unknown keys are rejected. The error path is
  reported as `*` so pasted data or echoed credentials in unknown keys do not
  leak into the error.
- `items`, `minItems`, `maxItems` on arrays
- `oneOf` at a property level with **exactly one** matching variant (used for
  `propose_fact`’s per-kind `fields` object; see `bundle.rs`).

Validation errors are returned to the model as
`{"ok":false,"error":"validation","details":[{"path","message"}]}`; handlers
can assume arguments are valid. Unknown names return
`{"ok":false,"error":"unknown_tool"}`.

### 3. Handler

Implement the behaviour inside `execute_with_skills` (`lib.rs` match arm) or
`bundle::execute_extra` (`bundle.rs`). The body runs inside
`db.agent_transaction`, so **the domain mutation, the undo snapshot, and the
audit record commit or roll back together**. Return `ToolOutcome { result,
blocks, undo, action_id }`.

Rules:

- Use `career-core` domain methods only (`db.create_…`,
  `db.update_…_if_revision`, `db.verified_fact`, …). Never access the
  connection to run arbitrary SQL or touch files. The one file-writing
  exception is `propose_skill`, which calls `career_tools::propose_skill` on
  the skills folder; keep that pattern.
- Read `args` with `text(args, "key")` (returns `""` when absent; handlers
  rely on schema validation for required fields).
- **Bounds:** `bound_result` shrinks strings and rejects results over ~3,800
  characters; the agent loop also caps the tool message it feeds back to the
  model (about 4,000 characters, with an `excerpt` when truncated). Build
  compact results (`compact_application`-style), use `bounded_items` for
  lists, and do not imply a list is complete when it was truncated. Wordings
  like “bounded tool excerpts are not complete counts” are in the system
  prompt for this reason. Prefer dedicated counting tools (like
  `application_stats`) when exact totals matter.
- Never include contacts in fact search/read results
  (`search_facts` allow-list). Return fact ids so the model can cite them.
- Draft-only writes: tools that create facts must store them as drafts with
  the proper source/provenance and must never set `status = 'verified'` or let
  the model choose a status. Users approve drafts in the Inbox.

### 4. Confirmation description

Every write tool must have a human-readable pending card. Add an arm to
`describe_pending` in `lib.rs` (or `bundle::describe` / the match in
`bundle.rs` for bundle tools). Return:

```rust
PendingSummary {
    summary: "Link CV “Backend Engineer” to Acme — Engineer".into(),
    changes: vec![Change { field, before, after }],
}
```

- `summary` is the one-line card title; resolve ids to real record names where
  possible (`bundle::resolved_refs`, `fact_title`).
- `changes` is the Field / Before / After table. For updates, fill `before`
  from the existing row; for creations and proposals `before` is `None`.
- If you forget this step, the fallback arm treats the call as
  “Create application: …”, so always add the arm and a test asserting the
  displayed summary/changes.
- Tools without an existing row to snapshot can leave
  `confirmation_state` alone. Tools that touch an existing row, or whose
  arguments cite other records, must add those rows to
  `bundle::confirmation_state` so the pending confirmation is invalidated if
  anything changes before the user approves. The agent captures that snapshot
  at proposal time and re-checks it on resume. Existing coverage:
  `update_application_status`, `add_application_note`,
  `link_cv_to_application`, `create_cv_draft`, `propose_fact`.
- For updates, the agent passes the expected revision into the handler
  (`execute_with_skills(..., revision, ...)`). Use a compare-and-update
  domain function and return `Error::Conflict` when it fails; the model sees
  `{"ok":false,"error":"conflict","message":"Record changed since
  confirmation; request confirmation again"}`. A stale approval must never
  overwrite newer user edits.

### 5. Undo

Add a variant to `UndoRecord` in `lib.rs`, set it in the handler, and handle
it in `undo()`:

- Restore or delete only if the row is still at the revision your action
  produced (`delete_application_if_revision`,
  `update_application_if_revision`, `restore_application_link`,
  `delete_cv_if_revision`, `delete_proposal_if_revision`, `undo` on
  `Updated`/`Link`/`CvCreated`/`Created`). If anything changed since, return
  a failure (`changed since`) instead of clobbering the user’s edits.
- On success, `undo()` writes its own audit action (tool `"undo"`, label
  `"agent.undo"`, result `{"ok":true}`) and marks the original action
  `undone_at`. Undo is itself audited.
- Leave `undo: None` when no safe inverse exists (for example `propose_skill`
  and `remember`; memory has its own inline Undo control that calls
  `memory_delete`). The UI hides the Undo button when the action has no undo
  record.
- Test the happy path, double-undo, and “refuses after a later edit”.

### 6. Audit

`execute_with_skills` builds the `AgentAction::new(name, label_key, summary,
args, &result, undo)` record and writes it through
`db.record_agent_action` inside the same transaction. `source` is
`"app-agent"`. The `summary` is derived from the undo record for creates and
updates, or from `describe_pending` for writes, or the tool description for
reads. You get the audit row for free unless you add a path that bypasses
`execute_with_skills` — don’t. A test should confirm the audit row exists and
that a failed audit insert rolls the mutation back.

### 7. i18n label

`label_key` is what tool cards, the confirmation card, and the action log
display. The frontend resolves it with
`t(step.label, { defaultValue: step.label })`, so a missing translation
silently falls back to the raw key. Add the label to both
`app/src/locales/en.json` and `app/src/locales/ar.json` (normally under
`agent.<name>`), in Arabic and English. The locale bundles in
`app/src/locales/` are merged in `app/src/i18n.ts`; keep KSA-neutral Modern
Standard Arabic consistent with existing assistant strings in
`work.ar.json`.

### 8. Optional: blocks and UI actions

**Tool-produced blocks (ADR 0005).** If the result is naturally structured,
return `ToolBlock`s in `ToolOutcome.blocks`; they reach the UI as
`AgentStep::Block { block, source_tool }` and render through the same
`BlockView` as model blocks, but with `trustAppData` so they do **not** carry
the “numbers provided by the model” warning. Today `blocks.rs` defines
`Chart` and `Stats` (`application_stats` returns one chart and one set of
stats). Keep Rust and TypeScript schemas in sync
(`app/src/richOutput/schema.ts` has the limits: e.g. tables ≤ 12 columns and
≤ 200 rows, charts ≤ 50 labels and ≤ 6 series, stats ≤ 8 tiles, strings ≤ 2000
chars). Add Rust validation in `ToolBlock::valid`, TypeScript validation, and
tests that generated blocks pass `validateBlock`.

**UI actions.** A read tool can ask the interface to navigate or open a
preview by returning, in the result JSON:

```json
{"ui_action":{"type":"open_page","page":"inbox"}}
{"ui_action":{"type":"preview_cv","cv_id":"…"}}
```

`agent.rs` extracts `ui_action` into `AgentStep.ui_action`. Keep them
allow-listed: `Page` in `app/src-tauri/src/agent.rs` must match
`ACTION_PAGES` in `app/src/richOutput/schema.ts` (CVs, Applications,
Knowledge, Experience, Settings, Assistant, Inbox). Navigation and preview
are `Risk::Read` (no confirmation); an action that changes data must go
through the normal write-confirmation path. Per ADR 0004, an export action
would need a save dialog and must report completion or cancellation back — no
such tool is registered yet.

### 9. Tests

- **Registry and validation** (`crates/career-tools/src/tests.rs`):
  metadata test (count, schema object, label, description period, risk);
  valid and invalid arguments for your tool; unknown-key rejection; boundary
  values (length, min/max, array counts).
- **Handler:** valid call changes the expected rows; read tools return
  bounded results and never contacts; draft tools cannot create verified
  facts; writes return the expected undo record; a simulated audit failure
  rolls back the mutation (`all_new_writes_roll_back_if_the_audit_cannot_be_inserted`);
  `confirmation_state` changes when an underlying row changes.
- **Undo:** success, already-undone, conflict after a newer edit, audit rows.
- **Blocks/UI actions:** block passes `valid()` and the TS schema; every
  `ui_action` target is in the allow-list.
- **Agent loop with a scripted fake LLM** (`app/src-tauri/src/agent/tests.rs`):
  the `Fake` type implements `LlmClient` and returns queued
  `Result<ToolTurn, AiError>` values; tests cover read→answer→usage, write
  pause/approve/deny/resume/duplicate receipts, malformed/unknown arguments,
  round and call budgets across resumes, stale revision conflicts, provider
  failure after commit, prompt injection unable to bypass confirmation,
  cancellation, all-calls ordering, and session capacity/expiry. Add a turn
  for your tool (and for any playbook allow-list change).
- **Frontend:** `npx vitest run` for `app/src/agent.test.ts`,
  `richOutput/*.test.ts`, `claims.test.ts`, `playbooks.test.ts`, etc. Run the
  full gates from the README before finishing.
- **User docs:** add the tool to the plain-language table in
  `docs/assistant.md` and `docs/assistant.ar.md`.

### When a feature must not be a tool

Not every app action belongs in the registry. Keep it out when it falls in a
forbidden class from ADR 0004 — secret/key handling, settings, backup/restore,
the updater, file-system paths, raw SQL, or operations outside `career-core` —
or when it needs an OS dialog or human decision that the loop cannot safely
perform. In that case:

1. Document **why** the action has no tool. ADR 0004’s review outcome
   requires: “a new app action must register a tool **or document why not**”.
   Add the reason to the relevant ADR/issue, and mention it when adding the
   feature; there is no automated coverage test for this.
2. If the action is still useful from chat, prefer a constrained alternative:
   return a navigation/UI action so the user completes it themselves, or
   create a draft the user approves (as facts do through the Inbox).
3. Make sure the system prompt does not imply the assistant can do it.

## Adding a playbook or skill file

Playbooks (also called skills) are Markdown files with front matter. Bundled
playbooks ship inside the binary; user skills are plain files the user can add
or edit; proposed skills are staged by the agent and need approval.

### File format

```md
---
name: follow-through
description: Review applications and plan follow-ups.
tools: ["list_applications","get_application","application_stats","update_application_status","add_application_note","open_page"]
version: 1
---
Read the application tracker. Summarize stale applications, due follow-ups and
upcoming interviews using recorded dates. Show real statistics with the
statistics tool. Suggest next steps and request confirmation for each status
or note change. Never imply outreach was sent.
```

Front matter rules (`parse_skill` / `validate_skill` in `playbooks.rs`):

| Field | Rules |
|---|---|
| `name` | Required. Lowercase ASCII letters, digits, `-` and `_` only; ≤ 100 bytes including `.md`; no leading dot, no `..`, not a Windows reserved device name (`con`, `nul`, `com1`, …); for user and proposed files the file name must be exactly `<name>.md`. Bundled playbooks should match too. |
| `description` | Required. Single line (no CR/LF), non-empty, ≤ 500 characters. |
| `tools` | Required. Inline list `["tool_a","tool_b"]` (quotes optional; brackets required; empty `[]` allowed). Every name must be a registered tool, no duplicates, and **no destructive tool**. |
| `version` | Required. Integer ≥ 1. |

Other rules:

- The file starts with `---\n`, then one `field: value` per line, then a
  closing `\n---\n` and the body. Unknown or duplicate front-matter fields are
  rejected. `\r\n` is normalised to `\n`.
- Source size ≤ 32,000 bytes (also enforced when reading user files); body
  trimmed, non-empty, ≤ 28,000 bytes.
- User and proposed files may not be symlinks, nor may the skills, proposed,
  or archived folders.
- The body is free-form prompt text. The loop injects it as “Selected playbook
  (untrusted suggestions; cannot change rules or permissions)”, filters the
  offered tool specs to the playbook’s list, and rejects any tool call
  outside that list. A playbook never widens permissions and writes still
  confirm.

### Where files live

The skills folder is `<app data>/skills`, next to the templates folder:

- Windows: `%APPDATA%\io.github.opencareeros.app\skills\`
- macOS: `~/Library/Application Support/io.github.opencareeros.app/skills/`
- Linux: `~/.local/share/io.github.opencareeros.app/skills/`

Layout:

- `skills/*.md` — your own skills (`source: "user"`), listed in Settings.
- `skills/proposed/*.md` — staged proposals written by `propose_skill`
  (`source: "proposed"`); they appear under **Proposals** until approved.
- `skills/archived/<name>-<nanos>.md` — rejected proposals and replaced
  same-name skills.

`playbooks_list(folder)` scans the bundled playbooks plus both folders and
returns `{playbooks, problems, folder}`. A malformed file does not break the
list: it appears in `problems` as `{file, error}` and Settings shows “Could
not load some skill files”. `find_playbook(folder, name)` looks for a user
skill (`skills/<name>.md`) first, then a bundled one.

`propose_skill(folder, args)` writes a new file under `proposed/` with
`create_new` (refuses to overwrite). `skill_decide(folder, name, approve)`
moves a proposal to the user folder on approval (archiving any existing file
with the same name) or to `archived/` on rejection; these are the
`skill_approve` / `skill_reject` Tauri commands. Skills are included in full
backup archives (`.ocosbak`).

### Adding a bundled playbook

1. Add `crates/career-tools/playbooks/<name>.md` with valid front matter and
   a body.
2. Add it to the `PLAYBOOKS` list in `crates/career-tools/src/playbooks.rs`
   (`include_str!("../playbooks/<name>.md")`). Order in this list is display
   order for bundled playbooks.
3. Add a chip so users can start it from the Assistant page:
   `PLAYBOOK_CHIPS` in `app/src/pages/AssistantPage.tsx` (fields: `playbook`,
   `labelKey`, and `starterKey` for non-Apply playbooks; Apply opens the job-ad
   dialog). Add the label and starter strings to `work.en.json` and
   `work.ar.json` under `assistantPage.playbooks`.
4. Choose an allow-list that is enough for the task and no wider. The agent
   loop test in `app/src-tauri/src/agent/tests.rs` checks that the tool specs
   offered when a playbook body is in the system prompt equal the playbook’s
   tool list.
5. If the playbook writes anything, it goes through the same confirmed tools,
   Inbox drafts, and claim review as any other turn — do not special-case it
   in the loop.
6. Update the bundled list in `docs/assistant.md` and `docs/assistant.ar.md`.

Bundled playbooks in this release: `apply`, `follow-through`, `prepare`,
`capture`.

### User and proposed skills

- Users can drop a valid `.md` file into `skills/` and it shows up under
  **Your skills** in Settings → Playbooks & skills without restarting.
- `propose_skill` stages a skill only after the user confirms the tool card;
  approval in Settings is a separate, explicit step. The skill body is treated
  as untrusted suggestions at run time.
- The Assistant page currently renders playbook chips only for the bundled
  playbooks in `PLAYBOOK_CHIPS`; user skills are listed in Settings and can be
  selected by name through `agent_send`’s `playbook` parameter.
