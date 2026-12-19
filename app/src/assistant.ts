import { baseUrlHost } from "./aiCard";
import type { AiProviderInfo, AiSettings, ChatMessage } from "./api";

export type { ContextMode } from "./api";

export const CHAT_MAX_MESSAGES = 40;
export const CHAT_MAX_CONTENT_CHARS = 8000;
/** Show the composer character counter when approaching the limit. */
export const CHAT_CHAR_COUNTER_THRESHOLD = 7200;

export function trimComposerDraft(raw: string): string {
  return raw.replace(/\r\n/g, "\n");
}

export function isComposerEmpty(raw: string): boolean {
  return raw.trim().length === 0;
}

export function shouldShowCharCounter(length: number): boolean {
  return length >= CHAT_CHAR_COUNTER_THRESHOLD;
}

export type UserMessageValidationCode = "empty" | "tooLong";

export function validateUserMessageContent(
  raw: string,
): UserMessageValidationCode | null {
  const trimmed = raw.trim();
  if (!trimmed) return "empty";
  if (trimmed.length > CHAT_MAX_CONTENT_CHARS) return "tooLong";
  return null;
}

export type MessageListValidationCode =
  "tooMany" | "contentTooLong" | "lastMustBeUser";

export function validateMessageListForChat(
  messages: ChatMessage[],
): MessageListValidationCode | null {
  if (messages.length > CHAT_MAX_MESSAGES) return "tooMany";
  for (const message of messages) {
    if (message.content.length > CHAT_MAX_CONTENT_CHARS) {
      return "contentTooLong";
    }
  }
  const last = messages[messages.length - 1];
  if (last?.role !== "user") return "lastMustBeUser";
  return null;
}

export function normalizeOutgoingUserContent(raw: string): string {
  return raw.trim();
}

export function appendUserTurn(
  messages: ChatMessage[],
  userContent: string,
): ChatMessage[] {
  return [
    ...messages,
    { role: "user", content: normalizeOutgoingUserContent(userContent) },
  ];
}

export function isAiConfigurationReady(
  settings: AiSettings,
  providers: AiProviderInfo[],
): boolean {
  if (!settings.provider || !settings.model?.trim()) return false;
  const info = providers.find((p) => p.id === settings.provider);
  if (!info) return false;
  if (info.needs_key && settings.keys[settings.provider] !== true) {
    return false;
  }
  return true;
}

/** Host or provider label shown in context disclosure before the first chat reply. */
export function resolveDisclosureHost(
  settings: AiSettings,
  providers: AiProviderInfo[],
  replyHost?: string | null,
): string {
  const fromReply = replyHost?.trim();
  if (fromReply) return fromReply;

  const providerId = settings.provider;
  if (!providerId) return "—";

  const info = providers.find((p) => p.id === providerId);
  if (providerId === "local" || providerId === "custom") {
    const base =
      settings.base_url?.trim() || info?.default_base_url?.trim() || "";
    const host = base ? baseUrlHost(base) : null;
    if (host) return host;
  }
  return info?.name ?? providerId;
}
