import type { Profile, Skill } from "./api";
import { greeting } from "./format";
import type { Language } from "./language";

export interface CompletenessInput {
  profile: Pick<
    Profile,
    "full_name" | "headline" | "summary" | "location"
  > | null;
  contactsCount: number;
  educationCount: number;
  skillsCount: number;
}

/**
 * Computes profile completeness as an integer percentage (0..100).
 *
 * Weights (total = 100):
 * - profile.full_name non-empty: 20
 * - profile.headline non-empty:  15
 * - profile.summary non-empty:   15
 * - profile.location non-empty:  10
 * - at least one contact:        15
 * - at least one education row:  10
 * - at least one skill:          15
 */
export function computeProfileCompleteness({
  profile,
  contactsCount,
  educationCount,
  skillsCount,
}: CompletenessInput): number {
  let score = 0;

  if (profile?.full_name?.trim()) score += 20;
  if (profile?.headline?.trim()) score += 15;
  if (profile?.summary?.trim()) score += 15;
  if (profile?.location?.trim()) score += 10;

  if (contactsCount > 0) score += 15;
  if (educationCount > 0) score += 10;
  if (skillsCount > 0) score += 15;

  return score;
}

export function formatGreetingWithName(
  date: Date,
  lang: Language,
  fullName?: string | null,
): string {
  const base = greeting(date, lang);
  const name = fullName?.trim();
  if (!name) return base;
  return lang === "ar" ? `${base} يا ${name}` : `${base}, ${name}`;
}

export interface SkillGroup {
  category: string;
  items: Skill[];
}

export function groupSkillsByCategory(
  skills: Skill[],
  uncategorizedLabel: string,
): SkillGroup[] {
  const buckets = new Map<string, Skill[]>();

  for (const skill of skills) {
    const category = skill.category?.trim() || uncategorizedLabel;
    const list = buckets.get(category);
    if (list) {
      list.push(skill);
    } else {
      buckets.set(category, [skill]);
    }
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => {
      if (a === uncategorizedLabel && b !== uncategorizedLabel) return 1;
      if (b === uncategorizedLabel && a !== uncategorizedLabel) return -1;
      return a.localeCompare(b);
    })
    .map(([category, items]) => ({
      category,
      items: [...items].sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

export function isDateRangeValid(startDate: string, endDate: string): boolean {
  const start = startDate.trim();
  const end = endDate.trim();
  if (!start || !end) return true;
  return end >= start;
}

export function normalizeOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Converts a stored date string (YYYY-MM or YYYY-MM-DD) to YYYY-MM for <input type="month">. */
export function toMonthValue(value: string | null | undefined): string {
  if (!value) return "";
  const match = /^(\d{4}-\d{2})/.exec(value.trim());
  return match?.[1] ?? "";
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === "string" && err.trim()) return err.trim();
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string"
  ) {
    const msg = (err as { message: string }).message.trim();
    if (msg) return msg;
  }
  return fallback;
}
