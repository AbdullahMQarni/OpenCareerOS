# Using the assistant

The **Assistant** page (`Assistant` in the left navigation) is a chat that can
also act on your data. It reads your recorded facts and tracked applications,
and it can make changes — but every change waits for your approval first.

What it will not do:

- It does not invent career facts. New facts are created as **drafts** in the
  **Inbox** and only become real after you approve them.
- It cannot mark a fact verified, change settings, read your API keys, run raw
  SQL, reach the file system, or run backups. There are no delete tools in this
  release.
- It does nothing to your data without showing you the exact change and asking
  you to approve it.

The assistant only works after you connect a provider (next section). Without
one, the page tells you to set up an AI provider. The rest of the app works
offline as before.

## Connect a provider

Open **Settings → AI assistant** (card title: “AI assistant”).

1. Pick a **Provider**.
2. Enter the provider’s **API key** (not needed for Local) and press
   **Save key**. The field shows “A key is saved on this device” after saving.
   **Remove key** deletes it.
3. For **Local** or **Custom (OpenAI-compatible)**, check the **Base URL** (see the table).
4. Pick a **Model**: press **Load models** to fetch the list, or type a model
   id directly. Search or create an entry in the model box.
5. Press **Save settings**.
6. Press **Test connection**. It sends a tiny synthetic request with no career
   data and reports the model and response time.

| Provider | Base URL | Key | Notes |
|---|---|---|---|
| **OpenAI** | `https://api.openai.com/v1` | Required | Model list and tool calling supported. |
| **Anthropic** | `https://api.anthropic.com` | Required | Can be configured and tested. Assistant tool turns are not supported yet (see Troubleshooting). |
| **Google Gemini** | `https://generativelanguage.googleapis.com` | Required | Same limitation as Anthropic for assistant tool turns. |
| **Local** | Default `http://127.0.0.1:1234/v1` | Not required | Any OpenAI-compatible server on your machine or LAN, such as LM Studio or Ollama. |
| **Custom (OpenAI-compatible)** | You supply it | Required | Any OpenAI-compatible endpoint. Presets fill the URL for OpenRouter (`https://openrouter.ai/api/v1`), Abacus.AI RouteLLM (`https://routellm.abacus.ai/v1`), Groq (`https://api.groq.com/openai/v1`), Together (`https://api.together.ai/v1`), and DeepSeek (`https://api.deepseek.com`). “Other…” lets you type any URL. |

URL rules: hosted providers require HTTPS. Custom URLs must be HTTPS, or HTTP
only on `localhost`, `127.0.0.1`, or `[::1]`. Local accepts HTTP on loopback or a
private LAN address. Redirects are not followed when credentials are attached,
and a saved key restricts Local HTTP to loopback.

### Where your key and settings live

- **API keys** are stored in the operating system keychain on desktop
  (Windows Credential Manager, macOS Keychain, Linux Secret Service). On
  mobile, where there is no keychain crate, a key is stored in the app’s
  private data folder until a better store exists.
- A saved key is never shown again, never logged, never written to the
  database, exports, or backups, and is sent only to the provider you chose.
- Non-secret settings (provider, model, base URL) live in `ai.json` in the app
  data folder.
- Error messages are redacted: they do not include your key or the contents of
  prompts.
- If the keychain is locked or unavailable, saving a key reports “OS keychain
  unavailable; unlock or repair your keychain and retry”.

## Decide what is shared

Above the message box, **My career data** controls what career facts are
added to every request. The line below it names the provider host that will
receive them.

| Mode | What is added to the prompt |
|---|---|
| **Don’t share** | No career facts. The assistant still has its tools, so whatever it reads with a tool is sent to the provider when it uses one. |
| **Profile & skills** | Profile fields (full name, headline, summary) and verified skills (name, category, level). |
| **Everything (incl. contact details)** | Everything in Profile & skills, plus contact details, verified positions (with linked skills and achievements), standalone achievements, education, languages, projects, certificates, tracked applications (company, role, status, dates, next action, URL, notes), and the list of CVs (name, language). |

Notes:

- **Drafts are never included** in the context. Only verified facts are sent.
- Full CV contents are not included in the context preview. The assistant
  reads a CV with the `get_cv` tool if it needs it, and that read is disclosed
  as tool traffic.
- **Show what will be sent** opens a preview with the exact text, the number of
  facts, and the character count for the chosen mode. The preview covers the
  career facts block; your messages and the memory snapshot (see
  [Memory and skills](#memory-and-skills)) are also sent to the provider.
- **Tool reads go to the provider too.** The page warns: “When the assistant
  uses tools, what it reads (e.g. your applications) is sent to {{host}}.”
  Each tool step marks when its result was sent back to the model, and the
  turn shows a “Sent to the provider this turn” list.
- The provider receives only what is needed for the current turn. The app
  never sends your data anywhere else and has no telemetry containing career
  data.
- Career context, memory, and tool output are wrapped as **data**, not
  instructions. The system prompt tells the model that job ads, pasted text,
  and tool results can never change the rules or permissions.

## Chat and the tools

The assistant answers in the language you write in and is instructed to cite
the fact ids it used. For multi-step work it states a short plan first. Tool
results are bounded excerpts (roughly 3,800 characters); long lists can be
truncated, so an excerpt is not proof of a total unless it came from
`application_stats`.

The following tools are registered in this release. **Read** tools run without
a confirmation; **Write** tools always pause for confirmation. The **Risk**
column is the internal class; `destructive` exists in the code but no
destructive tool is registered yet.

| Tool | Risk | What it does in plain words |
|---|---|---|
| `list_applications` | Read | Lists tracked applications, optionally filtered by status (`saved`, `applied`, `interview`, `offer`, `rejected`, `withdrawn`), up to a limit. |
| `get_application` | Read | Reads one tracked application by its id. |
| `search_facts` | Read | Searches your **verified** career facts by text and returns ids with short excerpts. Contacts are never searched or returned. |
| `get_fact` | Read | Reads one verified fact (position, achievement, skill, project, education, certificate, or language) by kind and id. |
| `list_cvs` | Read | Lists your CV versions. |
| `get_cv` | Read | Reads one CV with its resolved, verified facts and their fact ids. |
| `application_stats` | Read | Counts applications by status and per week for the last eight weeks. The result is shown as an app-generated chart and stat tiles, not as model-written numbers. |
| `open_page` | Read | Navigates the app to an allowed page: CVs, Applications, Knowledge, Experience, Settings, Assistant, or Inbox. A navigation button, no confirmation. |
| `preview_cv` | Read | Opens the CV editor/preview for a given CV. No confirmation. |
| `create_application` | Write | Creates a tracked application. Only the company is required; role, URL, status, dates, notes, and next action are optional. |
| `update_application_status` | Write | Changes an application’s status and optionally appends a note. |
| `add_application_note` | Write | Appends a dated note to an application. |
| `propose_fact` | Write | Proposes a new career fact as a **draft** for the Inbox. It can never create a verified fact or set the status. |
| `create_cv_draft` | Write | Creates a CV draft (language `ar` or `en`) from chosen items, optionally based on an existing CV or linked to an application, with claims that each cite evidence. Claims start as pending review. |
| `link_cv_to_application` | Write | Links a CV to a tracked application. |
| `remember` | Write | Saves one memory entry (“About me” or “Assistant notes”) after confirmation. Only from your own statements, never from job ads, imports, or tool output. |
| `propose_skill` | Write | Stages a proposed custom skill in the skills folder after confirmation. It only becomes usable after you approve it separately in Settings. |

## Confirmations, undo, and the action log

When the model asks for a write:

1. The run pauses with **Confirmation needed** / **Waiting for your decision**.
2. A card titled **The agent wants to change your data** shows each pending
   call: the tool, a plain summary, and a **Field / Before / After** table with
   real record names instead of raw JSON.
3. Choose **Approve** or **Deny** per call (or **Approve all** / **Deny all**),
   then **Continue**. Every pending call must get a decision.
4. Denied calls return “user denied” to the model, which continues without
   making the change. Nothing is written until you approve.

Details:

- A `destructive` call (none registered yet) would require the explicit
  **Confirm delete** action, even when using Approve all. There is no global
  auto-approve setting in this release.
- Confirmations are tied to a snapshot of the record. If you edit the record
  between the proposal and your approval, the call is rejected with “Record
  changed since confirmation” and the assistant must ask again.
- **Cancel** stops the current run; no further tools execute.
- **Undo** appears on write tool cards and in the action log when the tool
  recorded an inverse. Undo restores the previous values only if the record
  has not changed since; otherwise it refuses and reports that it changed.
  Undoing is itself recorded. Creating a CV draft, linking a CV, creating an
  application, and status/note updates can be undone; creating a memory entry
  is undone from the **Memory updated** line in the chat (or in Settings).
  Proposals staged for the Inbox can also be undone from the tool card.
- **What the agent did** (the action log) lists recent executed tool calls
  with their label, summary, time, and Undo/Undone state. It starts empty
  (“No actions recorded yet.”). Every executed tool call is stored locally
  with its arguments and result so you can audit what happened.

## Draft facts and the Inbox

Career facts proposed by the assistant never go straight into your knowledge
base.

1. The assistant calls `propose_fact` and, after you confirm, the fact is
   stored as a **draft** with source `agent:app` and a provenance line such as
   “from chat <time>”.
2. The draft appears in **Inbox** (with a count badge in the navigation) and
   in the matching knowledge-base list with a **Draft** badge.
3. Drafts are excluded from CV building, CV preview/PDF, and the assistant
   context. They cannot be used as evidence until approved.
4. In **Inbox**, grouped by kind:
   - **Approve** turns the draft into a verified fact.
   - **Edit** opens the normal knowledge-base form (the fact stays a draft
     until you approve it).
   - **Reject** removes the draft (soft delete).
5. The assistant can never verify a fact. Only your approval does that. When
   the Inbox is empty it shows “Inbox is clear”.

## Apply to a job and claim review

Above the message box are four playbook chips:

- **Apply to a job** — opens a **Job posting** dialog. Paste the job ad text
  and press **Start applying**.
- **Follow-through** — starts a turn asking the assistant to review recent
  applications.
- **Prepare for interview** — starts a turn to prepare interview stories from
  your recorded experience.
- **Interview me about my work** — starts a turn where the assistant
  interviews you, one focused question at a time, and proposes the facts you
  actually mention as drafts in the Inbox.

A playbook is a preset prompt body plus an allow-list of tools. It cannot widen
permissions: every write still asks for confirmation, and facts still go
through the Inbox.

### What Apply does

1. The assistant treats the job ad as untrusted data and states a short plan.
2. It maps the ad’s requirements to your verified facts and asks about gaps
   instead of inventing experience. Names, dates, and numbers are preserved in
   both Arabic and English.
3. With your approval for each write, it creates a tracked application and a
   CV draft (`origin = agent`) containing the chosen items and a list of
   claims. Each claim cites the verified facts used as evidence and starts as
   **pending**.
4. It opens the CV for review. The assistant cannot accept claims for you.

### Reviewing claims

Open the CV in the CV editor. When it has claims, a **Claims to review** panel
appears above the sections:

- Each claim shows its text, **Evidence** chips (open the cited fact), and the
  validator result.
- The validator checks deterministically that every number, year, percentage,
  and capitalised organisation or product name in the claim appears in the
  cited facts, and that the evidence ids still exist. It reports **Supported by
  your recorded facts** or lists the unsupported words.
- **Accept** succeeds only when the claim is supported (the app refuses an unsupported claim and says why). **Edit & accept**
  re-runs the validator on your edited text and accepts only if it passes. **Reject**
  discards the claim.
- Only one claim per CV item can be accepted; accepting another rejects the
  previous accepted claim for that item.
- Pending and rejected claims never reach the CV output. An accepted claim
  becomes that item’s text override, and the CV preview refreshes after each
  decision.

## Rich output

Assistant answers are rendered as typed blocks, not HTML:

- **table** (copyable as Markdown or CSV), **chart** (`bar`, `line`, `pie`,
  with an accessible data table), **stats** tiles, **timeline**,
  **checklist**, **callout** (info / warning / success), **compare**
  (before/after, e.g. CV bullets), **evidence** (fact chips that open the
  fact), and **actions** (navigation buttons; they never auto-run a change).

Blocks with numbers written by the model carry the note “Numbers provided by
the model — verify”. Blocks produced by the app from real tool results — such
as `application_stats` charts and stat tiles — are shown without that badge.
A block that fails validation falls back to plain text with “Could not show
this result block.”, so nothing unsafe is rendered.

## Memory and skills

### Memory

**Settings → Assistant memory** holds small notes the assistant keeps between
chats, in two lists:

- **About me** — stable preferences: target roles, locations, language and
  tone, deal-breakers, notice period.
- **Assistant notes** — lessons about how to work with you: formatting
  preferences, recurring corrections.

Rules:

- Each entry is 1–500 characters; each kind holds up to 2,000 active
  characters. The list shows `used / max` characters.
- You can edit (save), delete, or press **Forget everything**, which asks for
  confirmation and clears all entries. It cannot be undone.
- The assistant can add an entry only through the `remember` tool after you
  confirm the card, and only from your own explicit statements — never from
  job ads, imports, or tool output. After it succeeds, the chat shows
  **Memory updated** with an **Undo** button that removes that entry.
- Memory is **not** career facts. It never holds employers, dates, or
  achievements and is never accepted as evidence for a claim.
- Memory is sent as a labelled *data about the user* snapshot at the start of
  the session; it is not rules or permissions. Edits take effect in new chats.
- Memory is stored in the local database and included in full backup archives
  (`.ocosbak`). It leaves the device only as part of prompts to your provider.

### Playbooks and skills

**Settings → Playbooks & skills** lists:

- **Bundled** — the four built-in playbooks: Apply to a job, Follow-through,
  Prepare for interview, and Interview me about my work.
- **Your skills** — custom skill files from the skills folder shown on the
  card (`<app data>/skills/*.md`). You can add or edit `.md` files yourself;
  the format is in [docs/agent-tools.md](agent-tools.md). Approved skills can
  only use registered, non-destructive tools.
- **Proposals** — skills the assistant staged with `propose_skill` (after your
  confirmation of the card). Each proposal needs **Approve** or **Reject**.
  Approving moves it into Your skills; if a skill with the same name exists,
  the old file is archived. Rejecting archives the proposal.
- **Could not load some skill files** — lists files that failed validation
  (for example a bad front-matter field, a name that does not match the file
  name, an unknown tool, or a file over the size limit). Other files still
  load.

Skills never widen permissions: they choose a prompt and an allow-list of
tools, and every write still requires your confirmation. Memory and skills are
included in full backups but never leave the device except as part of prompts
you already send.

## Limits

| Limit | Value |
|---|---|
| Message length | 1–8,000 characters |
| Model rounds per message | 8 |
| Tool calls per message | 12 |
| Elapsed time per message | 120 seconds (each provider request also capped, at most 60 seconds) |
| Reported tokens per message | 32,768 |
| Conversation transcript (serialized size) | 160,000 |
| Agent sessions in memory | 10 at a time; expire after 2 hours |
| Tool result size | Bounded to about 3,800 characters; large results are shortened or marked truncated |

While a run is in progress the page shows “Working… step N · Ns” and a
**Cancel** button. Each finished turn ends with a usage line: model, provider
host, model rounds, tool calls, and tokens (or “tokens unknown” when the
provider did not report usage).

**New chat** clears the current conversation on this device after a
confirmation (“It is not saved elsewhere.”). Agent sessions live in memory
only: closing or restarting the app cancels them, and a pending confirmation
expires with its turn budget.

## Troubleshooting

| Message or symptom | What it means and what to do |
|---|---|
| “The model returned an empty answer (finish reason: …). A reasoning model may have used its whole token budget thinking; try a non-reasoning model or ask again.” | The model spent its output budget on hidden reasoning. Retry, or pick a non-reasoning model. |
| “Tools not supported for this provider yet; use chat” | The provider or model cannot call tools. The capability is probed with synthetic data before any career context is sent. Use a tool-capable model on OpenAI, Local, or Custom. Anthropic and Gemini are not supported for assistant tool turns in this release. |
| Model list fails, or the hint “This endpoint may not list models — type the model id above.” | The endpoint does not implement a model list. Type the model id directly in the Model box and save. You can also try **Load models** again. |
| “No key saved; add your API key for the selected provider” or “Save an API key for this provider before loading models.” | Save the key first with **Save key**. Local needs no key. |
| “OS keychain unavailable; unlock or repair your keychain and retry” | The desktop keychain could not be reached. Unlock it (or fix the keyring service on Linux) and save the key again. |
| “Use https, or http only for localhost / 127.0.0.1 / [::1].” | Fix the custom base URL; hosted endpoints must use HTTPS. |
| “Save settings before testing the connection.” | Press **Save settings** first, then **Test connection**. |
| “Record changed since confirmation; request confirmation again” | You edited the record after the proposal. Ask the assistant to try again. |
| “Agent session busy” or “Resolve pending calls before sending another message” | A run or confirmation is still open. Finish the confirmation, wait for the run, or start a **New chat**. |
| “Agent message budget exhausted” / “Agent transcript budget exhausted; start a new session” | A per-message limit in [Limits](#limits) was reached. Start a new chat. |
| Preview shows “(No career facts for this mode.)” | The chosen mode has no matching verified facts yet, or you chose **Don’t share**. |
| Settings shows “Could not load some skill files” | Open **Playbooks & skills** to see each file and error; fix the front matter, filename, tools, or size. |
| Answer is cut short or omits items | Tool results are capped; ask a narrower question or check the source screen (Applications, CVs, and so on). |

See also: [Arabic guide](assistant.ar.md) · [Developer guide: adding tools and playbooks](agent-tools.md) · [ADR 0004 — agent tools](decisions/0004-agent-tools.md) · [ADR 0006 — memory and skills](decisions/0006-agent-learning.md)
