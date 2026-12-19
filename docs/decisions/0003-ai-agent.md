# 0003 — AI agent (Phase 2)

Status: accepted 2026-12-19. Inputs: issue #1 (Phase 2), issue #2 (subscription research, decision
comment), a read-only debate with a second model.

## Decisions

1. **Provider layer first, agent second.** New crate `career-ai` (no Tauri dependency) holds a
   provider-agnostic `LlmClient`. Slice 1 ships provider settings, BYOK keys and a connection test.
   Slice 2 ships job-ad analysis, evidence retrieval, draft generation and claim validation.
2. **Providers:** OpenAI, Anthropic, Google Gemini (BYOK) and `local` (any OpenAI-compatible endpoint,
   e.g. LM Studio / Ollama, default `http://127.0.0.1:1234/v1`). Models are fetched live from each
   provider's model-list endpoint; the user may also type a model id.
3. **Subscriptions** (ChatGPT sign-in, Antigravity CLI): not in Phase 2 slice 1. A later opt-in desktop
   pilot for "Sign in with ChatGPT" behind the same `LlmClient` trait. Anthropic: API key only.
   Android: API key or user-run network endpoint only.
4. **Keys:** OS keychain on desktop (`keyring`). Never returned to the UI, never logged, never in the
   SQLite DB, backups or exports. Mobile has no keychain crate: keys live in the app-private data dir
   (Android sandbox) until a better store exists; documented limitation.
5. **Non-secret settings** (provider, model, base URL) in `ai.json` in the app data dir. No DB migration.
6. **Network rules:** HTTPS only, except loopback/LAN for `local`. Timeouts, response size cap, no
   redirect-following with credentials. Errors are redacted (no key, no prompt body).
7. **Disclosure:** the UI states which provider and host receive data and, in slice 2, exactly which
   fact fields are sent. The connection test sends no career data.
8. **Truth contract (slice 2):** every generated claim stores links to fact ids **and versions**
   (`updated_at`). A real id is not proof of support: the validator also flags numbers, seniority and
   responsibilities that do not appear in the cited fact, and the user must accept each claim. Job ads
   and imported documents are untrusted data, never instructions; generation has no tools that write
   facts or run commands.
9. **Platform order for verification:** Windows, then Linux (self-hosting users), macOS last.

## Out of scope for slice 1

Local MCP server, Antigravity CLI adapter, ChatGPT sign-in, local model discovery/RAM detection.
