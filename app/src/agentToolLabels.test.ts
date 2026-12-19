import { describe, expect, test } from "vitest";
import workAr from "./locales/work.ar.json";
import workEn from "./locales/work.en.json";

/** Copied from crates/career-tools/src/lib.rs, bundle.rs, and app/src-tauri/src/agent.rs */
const AGENT_TOOL_LABEL_KEYS = [
  "agent.list_applications",
  "agent.get_application",
  "agent.search_facts",
  "agent.create_application",
  "agent.update_application_status",
  "agent.remember",
  "agent.propose_skill",
  "agent.undo",
  "agent.get_fact",
  "agent.propose_fact",
  "agent.list_cvs",
  "agent.get_cv",
  "agent.application_stats",
  "agent.create_cv_draft",
  "agent.link_cv_to_application",
  "agent.add_application_note",
  "agent.open_page",
  "agent.preview_cv",
  "agent.unknown",
] as const;

function resolveTranslationKey(
  bundle: Record<string, unknown>,
  key: string,
): unknown {
  return key.split(".").reduce<unknown>((value, segment) => {
    if (value === null || typeof value !== "object") return undefined;
    return (value as Record<string, unknown>)[segment];
  }, bundle);
}

describe("agent tool label i18n keys", () => {
  test.each(AGENT_TOOL_LABEL_KEYS)("work.en has %s", (key) => {
    const value = resolveTranslationKey(workEn, key);
    expect(typeof value).toBe("string");
    expect((value as string).trim().length).toBeGreaterThan(0);
  });

  test.each(AGENT_TOOL_LABEL_KEYS)("work.ar has %s", (key) => {
    const value = resolveTranslationKey(workAr, key);
    expect(typeof value).toBe("string");
    expect((value as string).trim().length).toBeGreaterThan(0);
  });
});
