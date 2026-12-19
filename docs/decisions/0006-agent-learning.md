# 0006 — An agent that learns (memory + skills), with approval

Status: accepted 2026-12-19 (owner request: the agent should learn and improve itself, like Hermes
Agent). Reference read on 2026-12-19: Hermes keeps two small memory files (agent notes + user profile,
injected into the prompt as a session-start snapshot), a searchable session history, and creates/patches
skills after non-trivial work; skill writes are *not* approved by default (opt-in staging).

## Decision

1. **Two memories, local and inspectable.** `user_profile` (stable preferences: target roles, locations,
   language and tone, deal-breakers, notice period…) and `agent_notes` (lessons: what worked for this user,
   formatting preferences, recurring corrections). Plain text records with size caps (~2k chars each),
   stored in the local database, shown in Settings → Assistant memory where the user can read, edit and
   delete every entry. They are injected into the system prompt as a snapshot at session start and
   labelled as data about the user, never as instructions that change rules or permissions.
2. **Facts are not memory.** Career facts stay in the knowledge base. Memory never holds employers,
   dates or achievements; the agent cannot use memory to bypass the fact/claim rules.
3. **Learning signals:** accepted/rejected/edited claims and CV drafts, explicit thumbs up/down,
   corrections in chat ("shorter", "never use X"), completed applications.
4. **Self-written skills (playbooks).** After a multi-step task the agent may *propose* a skill (prompt +
   tool allow-list + card layout, same format as bundled skills, #12) or a patch to an existing one. It
   lands in the user skills folder as a **staged proposal**; the user approves, edits or rejects. Versioned;
   deletions are archived. A skill can only use tools already allowed by the risk policy; it cannot widen
   permissions.
5. **Approval by default** (unlike Hermes's default). Reason: this app holds sensitive personal data and
   memory/skills are a *persistent* prompt-injection target. Never write memory or skills from text that
   came from job ads, imported documents or tool output; only from what the user said or did. An opt-in
   "auto-save low-risk memory" switch may come later; skills always need approval.
6. **Visibility:** a "Memory updated" line in the chat with undo; a "What the assistant learned" list;
   "Forget everything" button; memory and skills are included in the full backup (#7 archive) and never
   leave the device except as part of prompts the user already sees in the context preview.
7. **Periodic review** (later): after N sessions the agent proposes cleanup/merges of memory entries.

## Delivery

After the Apply playbook (v0.9): v0.11 memory (read, edit, inject), v0.12 learning signals + staged
skill proposals. Needs: tool layer (ADR 0004), skills folder (#12), audit log.
