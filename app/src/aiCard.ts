import type { AiModel, AiProviderId } from "./api";

/** Trims whitespace; rejects empty keys. */
export function normalizeApiKey(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** http/https URL with a host, for local OpenAI-compatible servers. */
export function isValidBaseUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.hostname.length > 0;
  } catch {
    return false;
  }
}

function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
}

/** HTTPS base URL, or HTTP only on loopback — for custom OpenAI-compatible providers. */
export function isValidCustomBaseUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    if (url.hostname.length === 0) return false;
    if (url.protocol === "https:") return true;
    if (url.protocol === "http:") return isLoopbackHostname(url.hostname);
    return false;
  } catch {
    return false;
  }
}

/** Hostname from a base URL for disclosure (host only, no path/query). */
export function baseUrlHost(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.hostname.length > 0 ? url.hostname : null;
  } catch {
    return null;
  }
}

export type CustomProviderPresetId =
  "openrouter" | "abacus" | "groq" | "together" | "deepseek" | "other";

/** Known OpenAI-compatible endpoints (UI presets; user may edit the URL). */
export const CUSTOM_PROVIDER_PRESETS: ReadonlyArray<{
  id: Exclude<CustomProviderPresetId, "other">;
  baseUrl: string;
}> = [
  { id: "openrouter", baseUrl: "https://openrouter.ai/api/v1" },
  { id: "abacus", baseUrl: "https://routellm.abacus.ai/v1" },
  { id: "groq", baseUrl: "https://api.groq.com/openai/v1" },
  { id: "together", baseUrl: "https://api.together.ai/v1" },
  { id: "deepseek", baseUrl: "https://api.deepseek.com" },
] as const;

export function customPresetIdForBaseUrl(url: string): CustomProviderPresetId {
  const normalized = url.trim();
  for (const preset of CUSTOM_PROVIDER_PRESETS) {
    if (normalized === preset.baseUrl) return preset.id;
  }
  return "other";
}

export function customBaseUrlForPreset(
  id: CustomProviderPresetId,
): string | null {
  if (id === "other") return null;
  const preset = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === id);
  return preset?.baseUrl ?? null;
}

export interface ModelSelectOption {
  value: string;
  label: string;
}

/** Merges fetched models, current value, and typed search for a creatable select. */
export function buildModelSelectData(
  models: AiModel[],
  currentModel: string,
  search: string,
): ModelSelectOption[] {
  const out: ModelSelectOption[] = [];
  const seen = new Set<string>();

  const add = (value: string, label: string) => {
    if (!value || seen.has(value)) return;
    seen.add(value);
    out.push({ value, label: label || value });
  };

  const q = search.trim();
  if (q) add(q, q);

  for (const m of models) add(m.id, m.label);

  if (currentModel) add(currentModel, currentModel);

  return out;
}

export interface SettingsFormSnapshot {
  provider: AiProviderId;
  model: string;
  base_url: string | null;
}

export function snapshotsEqual(
  a: SettingsFormSnapshot,
  b: SettingsFormSnapshot,
): boolean {
  return (
    a.provider === b.provider &&
    a.model === b.model &&
    (a.base_url ?? "") === (b.base_url ?? "")
  );
}

/** Tauri invoke errors are often plain strings. */
export function invokeErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}
