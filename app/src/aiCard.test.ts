import { describe, expect, test } from "vitest";
import {
  buildModelSelectData,
  isValidBaseUrl,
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
