import { describe, expect, test } from "vitest";
import {
  buildModelSelectData,
  CUSTOM_PROVIDER_PRESETS,
  customBaseUrlForPreset,
  customPresetIdForBaseUrl,
  isValidBaseUrl,
  isValidCustomBaseUrl,
  normalizeApiKey,
  snapshotsEqual,
} from "./aiCard";

describe("normalizeApiKey", () => {
  test("trims and accepts non-empty keys", () => {
    expect(normalizeApiKey("  sk-test  ")).toBe("sk-test");
  });

  test("rejects whitespace-only", () => {
    expect(normalizeApiKey("")).toBeNull();
    expect(normalizeApiKey("   ")).toBeNull();
  });
});

describe("CUSTOM_PROVIDER_PRESETS", () => {
  test("preset base URLs match known endpoints", () => {
    const byId = Object.fromEntries(
      CUSTOM_PROVIDER_PRESETS.map((p) => [p.id, p.baseUrl]),
    );
    expect(byId.openrouter).toBe("https://openrouter.ai/api/v1");
    expect(byId.abacus).toBe("https://routellm.abacus.ai/v1");
    expect(byId.groq).toBe("https://api.groq.com/openai/v1");
    expect(byId.together).toBe("https://api.together.ai/v1");
    expect(byId.deepseek).toBe("https://api.deepseek.com");
  });
});

describe("customPresetIdForBaseUrl", () => {
  test("recognises preset URLs and falls back to other", () => {
    expect(customPresetIdForBaseUrl("https://api.groq.com/openai/v1")).toBe(
      "groq",
    );
    expect(customPresetIdForBaseUrl("https://example.com/v1")).toBe("other");
  });
});

describe("customBaseUrlForPreset", () => {
  test("returns URL for known presets only", () => {
    expect(customBaseUrlForPreset("together")).toBe(
      "https://api.together.ai/v1",
    );
    expect(customBaseUrlForPreset("other")).toBeNull();
  });
});

describe("isValidCustomBaseUrl", () => {
  test("requires https except on loopback http", () => {
    expect(isValidCustomBaseUrl("https://api.example.com/v1")).toBe(true);
    expect(isValidCustomBaseUrl("http://127.0.0.1:8080/v1")).toBe(true);
    expect(isValidCustomBaseUrl("http://localhost/v1")).toBe(true);
    expect(isValidCustomBaseUrl("http://192.168.1.1/v1")).toBe(false);
    expect(isValidCustomBaseUrl("")).toBe(false);
  });
});

describe("isValidBaseUrl", () => {
  test("accepts http and https with host", () => {
    expect(isValidBaseUrl("http://127.0.0.1:1234/v1")).toBe(true);
    expect(isValidBaseUrl("https://api.example.com/v1")).toBe(true);
  });

  test("rejects invalid URLs", () => {
    expect(isValidBaseUrl("")).toBe(false);
    expect(isValidBaseUrl("ftp://x")).toBe(false);
    expect(isValidBaseUrl("not-a-url")).toBe(false);
  });
});

describe("buildModelSelectData", () => {
  test("includes API models, search text, and current model", () => {
    const data = buildModelSelectData(
      [{ id: "gpt-4o", label: "GPT-4o" }],
      "custom-id",
      "gpt-",
    );
    const values = data.map((d) => d.value);
    expect(values).toContain("gpt-");
    expect(values).toContain("gpt-4o");
    expect(values).toContain("custom-id");
  });

  test("deduplicates ids", () => {
    const data = buildModelSelectData([{ id: "a", label: "A" }], "a", "a");
    expect(data.filter((d) => d.value === "a")).toHaveLength(1);
  });
});

describe("snapshotsEqual", () => {
  test("compares provider, model, and base_url", () => {
    expect(
      snapshotsEqual(
        { provider: "local", model: "m", base_url: "http://x" },
        { provider: "local", model: "m", base_url: "http://x" },
      ),
    ).toBe(true);
    expect(
      snapshotsEqual(
        { provider: "local", model: "m", base_url: null },
        { provider: "local", model: "m", base_url: "" },
      ),
    ).toBe(true);
    expect(
      snapshotsEqual(
        { provider: "openai", model: "m", base_url: null },
        { provider: "local", model: "m", base_url: null },
      ),
    ).toBe(false);
  });
});
