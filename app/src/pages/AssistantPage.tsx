import {
  Alert,
  Box,
  Button,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { invokeErrorMessage } from "../aiCard";
import {
  type AiProviderInfo,
  type AiSettings,
  aiChat,
  aiContextPreview,
  aiProviders,
  aiSettingsGet,
  type ChatMessage,
  type ContextPreview,
} from "../api";
import {
  appendUserTurn,
  CHAT_MAX_CONTENT_CHARS,
  type ContextMode,
  isAiConfigurationReady,
  isComposerEmpty,
  resolveDisclosureHost,
  shouldShowCharCounter,
  trimComposerDraft,
  validateMessageListForChat,
  validateUserMessageContent,
} from "../assistant";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";
import { RichMessage } from "../richOutput/RichMessage";
import type { ActionPage } from "../richOutput/schema";

export interface AssistantPageProps {
  greetingLine: string;
  topSlot?: ReactNode;
  onOpenSettings: () => void;
  onNavigate: (page: ActionPage) => void;
}

const modalSurface = {
  content: { backgroundColor: "var(--ocos-paper)" },
  header: { backgroundColor: "var(--ocos-paper)" },
  title: {
    fontFamily: "var(--mantine-font-family-headings)",
    fontWeight: 800,
    fontSize: "20px",
  },
} as const;

const paperCard = {
  backgroundColor: "var(--ocos-paper)",
  borderRadius: "var(--ocos-radius-card)",
  padding: "20px 22px",
} as const;

const SUGGESTED_PROMPT_KEYS = [
  "assistantPage.promptSummarize",
  "assistantPage.promptBullets",
  "assistantPage.promptSkillsGap",
  "assistantPage.promptRichTable",
  "assistantPage.promptRichChart",
] as const;

interface UiChatMessage extends ChatMessage {
  id: string;
}

function newUiMessage(
  role: ChatMessage["role"],
  content: string,
): UiChatMessage {
  return { id: crypto.randomUUID(), role, content };
}

function toWireMessages(messages: UiChatMessage[]): ChatMessage[] {
  return messages.map(({ role, content }) => ({ role, content }));
}

export function AssistantPage({
  greetingLine,
  topSlot,
  onOpenSettings,
  onNavigate,
}: AssistantPageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [providers, setProviders] = useState<AiProviderInfo[]>([]);

  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [composer, setComposer] = useState("");
  const [contextMode, setContextMode] = useState<ContextMode>("none");
  const [busy, setBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [replyHost, setReplyHost] = useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<ContextPreview | null>(null);

  const [newChatConfirmOpen, setNewChatConfirmOpen] = useState(false);

  const logEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const aiReady = useMemo(
    () => settings !== null && isAiConfigurationReady(settings, providers),
    [settings, providers],
  );

  const disclosureHost = useMemo(
    () =>
      settings ? resolveDisclosureHost(settings, providers, replyHost) : "—",
    [settings, providers, replyHost],
  );

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const [plist, saved] = await Promise.all([
        aiProviders(),
        aiSettingsGet(),
      ]);
      setProviders(plist);
      setSettings(saved);
    } catch {
      setProviders([]);
      setSettings(null);
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const logScrollKey = messages.length + (busy ? 0.5 : 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on new messages or thinking state
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [logScrollKey]);

  const composerLen = composer.length;

  const runChat = useCallback(
    async (nextMessages: ChatMessage[]) => {
      const listError = validateMessageListForChat(nextMessages);
      if (listError) {
        setChatError(t(`assistantPage.validation.${listError}`));
        return;
      }
      setBusy(true);
      setChatError(null);
      try {
        const result = await aiChat(nextMessages, contextMode);
        setReplyHost(result.host);
        setMessages((prev) => [
          ...prev,
          newUiMessage("assistant", result.reply),
        ]);
      } catch (err) {
        const message = invokeErrorMessage(err);
        setChatError(t("assistantPage.chatError", { message }));
      } finally {
        setBusy(false);
      }
    },
    [contextMode, t],
  );

  const handleSend = useCallback(() => {
    if (busy || !aiReady) return;
    const draft = trimComposerDraft(composer);
    const contentError = validateUserMessageContent(draft);
    if (contentError) {
      setChatError(t(`assistantPage.validation.${contentError}`));
      return;
    }
    const wireNext = appendUserTurn(toWireMessages(messages), draft);
    const lastUser = wireNext[wireNext.length - 1];
    if (lastUser && wireNext.length > messages.length) {
      const uiNext: UiChatMessage[] = [
        ...messages,
        newUiMessage("user", lastUser.content),
      ];
      setMessages(uiNext);
      setComposer("");
      setChatError(null);
      void runChat(wireNext);
    }
  }, [aiReady, busy, composer, messages, runChat, t]);

  const handleRetry = useCallback(() => {
    if (busy || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last?.role !== "user") return;
    void runChat(toWireMessages(messages));
  }, [busy, messages, runChat]);

  const handleComposerKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const openPreview = async () => {
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);
    try {
      const data = await aiContextPreview(contextMode);
      setPreviewData(data);
    } catch (err) {
      setPreviewError(
        t("assistantPage.previewError", {
          message: invokeErrorMessage(err),
        }),
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const copyAssistantMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be unavailable; avoid logging content.
    }
  };

  const clearConversation = () => {
    setMessages([]);
    setComposer("");
    setChatError(null);
    setNewChatConfirmOpen(false);
  };

  const requestNewChat = () => {
    if (messages.length === 0) {
      clearConversation();
      return;
    }
    setNewChatConfirmOpen(true);
  };

  const sendDisabled =
    busy || isComposerEmpty(composer) || composerLen > CHAT_MAX_CONTENT_CHARS;

  if (settingsLoading) {
    return (
      <Stack gap="xl">
        <Hero
          greetingLine={greetingLine}
          headline={t("assistantPage.headline")}
          topSlot={topSlot}
        />
        <Text c="var(--ocos-text-muted)">
          {t("assistantPage.loadingSettings")}
        </Text>
      </Stack>
    );
  }

  if (!aiReady) {
    return (
      <Stack gap="xl">
        <Hero
          greetingLine={greetingLine}
          headline={t("assistantPage.headline")}
          topSlot={topSlot}
        />
        <EmptyState
          title={t("assistantPage.setupTitle")}
          body={t("assistantPage.setupBody")}
          actionLabel={t("assistantPage.setupAction")}
          onAction={onOpenSettings}
        />
      </Stack>
    );
  }

  return (
    <Stack gap="xl">
      <Hero
        greetingLine={greetingLine}
        headline={t("assistantPage.headline")}
        topSlot={topSlot}
      />

      <Box style={paperCard}>
        <Stack gap="md">
          <Group justify="space-between" align="center" wrap="wrap">
            <Title order={2} style={{ fontSize: "22px" }}>
              {t("assistantPage.conversationTitle")}
            </Title>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={requestNewChat}
              disabled={busy}
            >
              {t("assistantPage.newChat")}
            </Button>
          </Group>

          <Box
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            style={{
              maxHeight: "min(52vh, 480px)",
              overflowY: "auto",
              padding: "4px 2px",
            }}
          >
            <Stack gap="sm">
              {messages.length === 0 && !busy && (
                <Stack gap="sm" align="flex-start">
                  <Text size="sm" c="var(--ocos-text-muted)">
                    {t("assistantPage.emptyHint")}
                  </Text>
                  <Group gap="xs">
                    {SUGGESTED_PROMPT_KEYS.map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="light"
                        size="xs"
                        radius="xl"
                        onClick={() => {
                          setComposer(t(key));
                          composerRef.current?.focus();
                        }}
                      >
                        {t(key)}
                      </Button>
                    ))}
                  </Group>
                </Stack>
              )}

              {messages.map((message) => {
                const isUser = message.role === "user";
                return (
                  <Group
                    key={message.id}
                    justify={isUser ? "flex-end" : "flex-start"}
                    align="flex-start"
                    wrap="nowrap"
                  >
                    <Box
                      style={{
                        maxWidth: "min(100%, 42rem)",
                        padding: "10px 14px",
                        borderRadius: "var(--ocos-radius-input)",
                        backgroundColor: isUser
                          ? "var(--ocos-saffron-tint)"
                          : "var(--ocos-sand)",
                        color: isUser
                          ? "var(--ocos-saffron-tint-text)"
                          : "var(--ocos-text)",
                      }}
                    >
                      {isUser ? (
                        <Text
                          component="div"
                          size="sm"
                          dir="auto"
                          style={{
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {message.content}
                        </Text>
                      ) : (
                        <RichMessage
                          text={message.content}
                          onNavigate={onNavigate}
                        />
                      )}
                      {!isUser && (
                        <Group justify="flex-end" mt={6}>
                          <Button
                            type="button"
                            variant="subtle"
                            size="compact-xs"
                            onClick={() =>
                              void copyAssistantMessage(message.content)
                            }
                          >
                            {t("assistantPage.copy")}
                          </Button>
                        </Group>
                      )}
                    </Box>
                  </Group>
                );
              })}

              {busy && (
                <Group gap="sm" role="status">
                  <Loader size="sm" />
                  <Text size="sm" c="var(--ocos-text-muted)">
                    {t("assistantPage.thinking")}
                  </Text>
                </Group>
              )}
              <div ref={logEndRef} />
            </Stack>
          </Box>

          {chatError && (
            <Alert
              color="red"
              variant="light"
              role="alert"
              styles={{
                root: {
                  backgroundColor: "var(--ocos-coral-tint)",
                  color: "var(--ocos-coral-tint-text)",
                },
              }}
            >
              <Group
                justify="space-between"
                align="center"
                wrap="wrap"
                gap="sm"
              >
                <Text size="sm" style={{ flex: 1 }}>
                  {chatError}
                </Text>
                {messages.length > 0 &&
                  messages[messages.length - 1]?.role === "user" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleRetry}
                      disabled={busy}
                    >
                      {t("assistantPage.retry")}
                    </Button>
                  )}
              </Group>
            </Alert>
          )}

          <Stack gap="xs">
            <Text size="sm" fw={600}>
              {t("assistantPage.contextLabel")}
            </Text>
            <SegmentedControl
              value={contextMode}
              onChange={(value) => setContextMode(value as ContextMode)}
              data={[
                { value: "none", label: t("assistantPage.contextNone") },
                { value: "profile", label: t("assistantPage.contextProfile") },
                { value: "all", label: t("assistantPage.contextAll") },
              ]}
              disabled={busy}
            />
            <Button
              type="button"
              variant="default"
              size="xs"
              w="fit-content"
              onClick={() => void openPreview()}
              disabled={busy}
            >
              {t("assistantPage.previewButton")}
            </Button>
            {contextMode !== "none" && (
              <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                {t("assistantPage.contextNotice", { host: disclosureHost })}
              </Text>
            )}
          </Stack>

          <Stack gap={4}>
            <Textarea
              ref={composerRef}
              label={t("assistantPage.composerLabel")}
              value={composer}
              onChange={(e) =>
                setComposer(trimComposerDraft(e.currentTarget.value))
              }
              onKeyDown={handleComposerKeyDown}
              dir="auto"
              autosize
              minRows={3}
              maxRows={10}
              disabled={busy}
              maxLength={CHAT_MAX_CONTENT_CHARS}
            />
            {shouldShowCharCounter(composerLen) && (
              <Text size="xs" c="var(--ocos-text-muted)" ta="end" dir="ltr">
                {t("assistantPage.charCounter", {
                  count: formatNumber(composerLen, language),
                  max: formatNumber(CHAT_MAX_CONTENT_CHARS, language),
                })}
              </Text>
            )}
            <Group justify="flex-end" mt="xs">
              <Button
                type="button"
                onClick={handleSend}
                disabled={sendDisabled}
                loading={busy}
              >
                {t("assistantPage.send")}
              </Button>
            </Group>
          </Stack>

          <Text size="xs" c="var(--ocos-text-muted)">
            {t("assistantPage.truthReminder")}
          </Text>
        </Stack>
      </Box>

      <Modal
        opened={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={t("assistantPage.previewTitle")}
        size="lg"
        radius="lg"
        styles={modalSurface}
      >
        <Stack gap="md">
          {previewLoading && (
            <Group gap="sm">
              <Loader size="sm" />
              <Text size="sm">{t("assistantPage.previewLoading")}</Text>
            </Group>
          )}
          {previewError && (
            <Alert color="red" variant="light" role="alert">
              {previewError}
            </Alert>
          )}
          {previewData && (
            <>
              <Text size="sm" c="var(--ocos-text-muted)">
                {t("assistantPage.previewStats", {
                  facts: formatNumber(previewData.facts, language),
                  chars: formatNumber(previewData.chars, language),
                })}
              </Text>
              <Text size="sm" dir="ltr">
                {t("assistantPage.previewHost", { host: disclosureHost })}
              </Text>
              <Box
                component="pre"
                dir="auto"
                style={{
                  margin: 0,
                  padding: "12px 14px",
                  borderRadius: "var(--ocos-radius-input)",
                  backgroundColor: "var(--ocos-cream)",
                  fontSize: "13px",
                  lineHeight: 1.45,
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  maxHeight: "50vh",
                  overflowY: "auto",
                  fontFamily: "ui-monospace, monospace",
                }}
              >
                {previewData.text || t("assistantPage.previewEmpty")}
              </Box>
            </>
          )}
        </Stack>
      </Modal>

      <ConfirmModal
        opened={newChatConfirmOpen}
        title={t("assistantPage.newChatConfirmTitle")}
        body={t("assistantPage.newChatConfirmBody")}
        confirmLabel={t("assistantPage.newChatConfirmAction")}
        cancelLabel={t("assistantPage.newChatCancel")}
        onConfirm={clearConversation}
        onClose={() => setNewChatConfirmOpen(false)}
      />
    </Stack>
  );
}
