import { describe, expect, test } from "vitest";
import type { AiProviderInfo, AiSettings } from "./api";
import {
  appendUserTurn,
  CHAT_MAX_CONTENT_CHARS,
  CHAT_MAX_MESSAGES,
  isAiConfigurationReady,
  isComposerEmpty,
  normalizeOutgoingUserContent,
  resolveDisclosureHost,
  shouldShowCharCounter,
  trimComposerDraft,
  validateMessageListForChat,
  validateUserMessageContent,
} from "./assistant";

const providers: AiProviderInfo[] = [
  {
    id: "openai",
    name: "OpenAI",
    needs_key: true,
    default_base_url: "",
  },
  {
    id: "local",
    name: "Local",
    needs_key: false,
    default_base_url: "http://127.0.0.1:1234/v1",
  },
  {
    id: "custom",
    name: "Custom",
    needs_key: true,
    default_base_url: "",
  },
];

function settings(partial: Partial<AiSettings>): AiSettings {
  return {
    provider: null,
    model: null,
    base_url: null,
    keys: {
      openai: false,
      anthropic: false,
      gemini: false,
      local: false,
      custom: false,
    },
    ...partial,
  };
}

describe("trimComposerDraft", () => {
  test("normalizes CRLF to LF", () => {
    expect(trimComposerDraft("a\r\nb")).toBe("a\nb");
  });
});

describe("validateUserMessageContent", () => {
  test("rejects empty and over-limit content", () => {
    expect(validateUserMessageContent("   ")).toBe("empty");
    expect(
      validateUserMessageContent("a".repeat(CHAT_MAX_CONTENT_CHARS + 1)),
    ).toBe("tooLong");
    expect(validateUserMessageContent("hello")).toBeNull();
  });
});

describe("validateMessageListForChat", () => {
  test("requires last message to be user", () => {
    expect(
      validateMessageListForChat([{ role: "assistant", content: "x" }]),
    ).toBe("lastMustBeUser");
    expect(
      validateMessageListForChat([{ role: "user", content: "x" }]),
    ).toBeNull();
  });

  test("enforces count and per-message length", () => {
    const many = Array.from({ length: CHAT_MAX_MESSAGES + 1 }, (_, i) => ({
      role: "user" as const,
      content: `m${i}`,
    }));
    expect(validateMessageListForChat(many)).toBe("tooMany");
    expect(
      validateMessageListForChat([
        { role: "user", content: "a".repeat(CHAT_MAX_CONTENT_CHARS + 1) },
      ]),
    ).toBe("contentTooLong");
  });
});

describe("appendUserTurn", () => {
  test("trims user content", () => {
    expect(appendUserTurn([], "  hi  ")).toEqual([
      { role: "user", content: "hi" },
    ]);
  });
});

describe("isAiConfigurationReady", () => {
  test("needs provider, model, and key when required", () => {
    expect(isAiConfigurationReady(settings({}), providers)).toBe(false);
    expect(
      isAiConfigurationReady(
        settings({ provider: "openai", model: "gpt-4" }),
        providers,
      ),
    ).toBe(false);
    expect(
      isAiConfigurationReady(
        settings({
          provider: "openai",
          model: "gpt-4",
          keys: {
            openai: true,
            anthropic: false,
            gemini: false,
            local: false,
            custom: false,
          },
        }),
        providers,
      ),
    ).toBe(true);
    expect(
      isAiConfigurationReady(
        settings({ provider: "local", model: "llama" }),
        providers,
      ),
    ).toBe(true);
  });
});

describe("resolveDisclosureHost", () => {
  test("prefers reply host", () => {
    expect(
      resolveDisclosureHost(
        settings({ provider: "openai", model: "x" }),
        providers,
        "api.openai.com",
      ),
    ).toBe("api.openai.com");
  });

  test("uses base URL host for local/custom", () => {
    expect(
      resolveDisclosureHost(
        settings({
          provider: "local",
          model: "m",
          base_url: "http://127.0.0.1:8080/v1",
        }),
        providers,
        null,
      ),
    ).toBe("127.0.0.1");
  });

  test("falls back to provider name", () => {
    expect(
      resolveDisclosureHost(
        settings({ provider: "openai", model: "m" }),
        providers,
        null,
      ),
    ).toBe("OpenAI");
  });
});

describe("composer helpers", () => {
  test("isComposerEmpty and shouldShowCharCounter", () => {
    expect(isComposerEmpty(" \n")).toBe(true);
    expect(shouldShowCharCounter(7199)).toBe(false);
    expect(shouldShowCharCounter(7200)).toBe(true);
  });

  test("normalizeOutgoingUserContent trims", () => {
    expect(normalizeOutgoingUserContent("  x  ")).toBe("x");
  });
});
