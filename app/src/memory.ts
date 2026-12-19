import type { MemoryEntry, MemoryKind } from "./api";

export const MEMORY_ENTRY_MAX_CHARS = 500;
export const MEMORY_KIND_CHAR_CAP = 2000;

export const MEMORY_KIND_ORDER: MemoryKind[] = ["user_profile", "agent_note"];

export function memoryTextValid(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= MEMORY_ENTRY_MAX_CHARS;
}

export function memoryKindCharTotal(
  entries: MemoryEntry[],
  kind: MemoryKind,
): number {
  return entries
    .filter((e) => e.kind === kind && e.status === "active")
    .reduce((sum, e) => sum + e.text.length, 0);
}

export interface MemoryKindGroup {
  kind: MemoryKind;
  items: MemoryEntry[];
  charTotal: number;
}

/** Active entries grouped for the settings screen. */
export function groupMemoryByKind(entries: MemoryEntry[]): MemoryKindGroup[] {
  const active = entries.filter((e) => e.status === "active");
  return MEMORY_KIND_ORDER.map((kind) => {
    const items = active.filter((e) => e.kind === kind);
    return {
      kind,
      items,
      charTotal: items.reduce((sum, e) => sum + e.text.length, 0),
    };
  });
}
