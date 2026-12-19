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
