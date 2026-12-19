import {
  Alert,
  Box,
  Button,
  Group,
  Loader,
  Menu,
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
import {
  type ConfirmationUiState,
  confirmationToDecisions,
  initConfirmationState,
  reduceTurnToSegment,
  type TurnSegmentView,
} from "../agent";
import { invokeErrorMessage } from "../aiCard";
import {
  type AgentAction,
  type AgentTurn,
  type AiProviderInfo,
  type AiSettings,
  agentActions,
  agentCancel,
  agentDecide,
  agentSend,
  agentUndo,
  aiContextPreview,
  aiProviders,
  aiSettingsGet,
  type ContextPreview,
  memoryDelete,
  type PlaybookInfo,
  playbooksList,
} from "../api";
import {
  CHAT_MAX_CONTENT_CHARS,
  type ContextMode,
  isAiConfigurationReady,
  isComposerEmpty,
  resolveDisclosureHost,
  shouldShowCharCounter,
  trimComposerDraft,
  validateUserMessageContent,
} from "../assistant";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";
import type { ActionPage } from "../richOutput/schema";
import {
  AgentActionsLog,
  AgentConfirmationPanel,
  AgentSegmentBlock,
  ConfirmationLiveAnnouncer,
  useFocusFirstApprove,
} from "./agentDisplay";

export interface AssistantPageProps {
  greetingLine: string;
  topSlot?: ReactNode;
  onOpenSettings: () => void;
  onNavigate: (page: ActionPage) => void;
  onPreviewCv: (cvId: string) => void;
  onInboxMaybeChanged?: () => void;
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

const SUGGESTED_PROMPT_KEYS = [
  "assistantPage.promptLastApplication",
  "assistantPage.promptAddApplication",
  "assistantPage.promptMarkInterview",
  "assistantPage.promptDataAnalystSkills",
] as const;

const PLAYBOOK_CHIPS = [
  {
    playbook: "apply",
    labelKey: "assistantPage.playbooks.apply",
    needsJobAd: true as const,
  },
  {
    playbook: "follow-through",
    labelKey: "assistantPage.playbooks.followThrough",
    starterKey: "assistantPage.playbooks.starters.followThrough",
  },
  {
    playbook: "prepare",
    labelKey: "assistantPage.playbooks.prepare",
    starterKey: "assistantPage.playbooks.starters.prepare",
  },
  {
    playbook: "capture",
    labelKey: "assistantPage.playbooks.capture",
    starterKey: "assistantPage.playbooks.starters.capture",
  },
] as const;

type ChatEntry =
  | { kind: "user"; id: string; text: string }
  | { kind: "segment"; id: string; segment: TurnSegmentView };

interface PendingConfirmation {
  sessionId: string;
  pending: TurnSegmentView["pending"];
  ui: ConfirmationUiState;
  segmentId: string;
}

export function AssistantPage({
  greetingLine,
  topSlot,
  onOpenSettings,
  onNavigate,
  onPreviewCv,
  onInboxMaybeChanged,
}: AssistantPageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [providers, setProviders] = useState<AiProviderInfo[]>([]);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [composer, setComposer] = useState("");
  const [contextMode, setContextMode] = useState<ContextMode>("none");
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [turnError, setTurnError] = useState<string | null>(null);
  const [replyHost, setReplyHost] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(
    null,
  );
  const [retryPayload, setRetryPayload] = useState<{
    message: string;
    sessionId: string | null;
  } | null>(null);

  const [actionLog, setActionLog] = useState<AgentAction[]>([]);
  const [actionsOpen, setActionsOpen] = useState(true);
  const [actionUndoBusy, setActionUndoBusy] = useState<string | null>(null);
  const [undoneActionIds, setUndoneActionIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [undoneMemoryIds, setUndoneMemoryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [undoFlash, setUndoFlash] = useState<Record<string, string>>({});

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<ContextPreview | null>(null);

  const [newChatConfirmOpen, setNewChatConfirmOpen] = useState(false);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [jobAdDraft, setJobAdDraft] = useState("");
  const [userSkills, setUserSkills] = useState<PlaybookInfo[]>([]);

  const logEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const inflightRef = useRef(0);
  const cancelledRunRef = useRef(false);
  const firstApproveRef = useRef<HTMLButtonElement>(null);

  const aiReady = useMemo(
    () => settings !== null && isAiConfigurationReady(settings, providers),
    [settings, providers],
  );

  const disclosureHost = useMemo(
    () =>
      settings ? resolveDisclosureHost(settings, providers, replyHost) : "—",
    [settings, providers, replyHost],
  );

  const hasUserMessages = entries.some((e) => e.kind === "user");
  const confirmationActive = confirmation !== null;

  useFocusFirstApprove(confirmationActive, firstApproveRef);

  const refreshActionLog = useCallback(async () => {
    try {
      const list = await agentActions(20);
      setActionLog(list);
    } catch {
      setActionLog([]);
    }
  }, []);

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

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await playbooksList();
        if (cancelled) return;
        const activeUser = result.playbooks
          .filter((p) => p.source === "user")
          .sort((a, b) => a.name.localeCompare(b.name));
        setUserSkills(activeUser);
      } catch {
        if (!cancelled) setUserSkills([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (aiReady) void refreshActionLog();
  }, [aiReady, refreshActionLog]);

  const logScrollKey =
    entries.length + (busy ? 0.5 : 0) + (confirmation ? 0.25 : 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on new content
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [logScrollKey]);

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  const ingestTurn = useCallback((turn: AgentTurn) => {
    if (!cancelledRunRef.current) {
      setSessionId(turn.session_id);
    } else {
      cancelledRunRef.current = false;
    }
    setReplyHost(turn.host);
    const segment = reduceTurnToSegment(turn);
    const segmentId = crypto.randomUUID();
    setEntries((prev) => [
      ...prev,
      { kind: "segment", id: segmentId, segment },
    ]);

    if (turn.status === "needs_confirmation" && turn.pending.length > 0) {
      setConfirmation({
        sessionId: turn.session_id,
        pending: turn.pending,
        ui: initConfirmationState(turn.pending),
        segmentId,
      });
      setTurnError(null);
    } else {
      setConfirmation(null);
      if (turn.status === "error" && turn.error) {
        setTurnError(turn.error);
      } else {
        setTurnError(null);
      }
    }
  }, []);

  const runAgentSend = useCallback(
    async (
      message: string,
      forSessionId: string | null,
      playbook?: string | null,
    ) => {
      const ticket = ++inflightRef.current;
      setBusy(true);
      setTurnError(null);
      setRetryPayload({ message, sessionId: forSessionId });
      try {
        const turn = await agentSend(
          forSessionId,
          message,
          contextMode,
          playbook ?? null,
        );
        if (ticket !== inflightRef.current) return;
        ingestTurn(turn);
        await refreshActionLog();
        onInboxMaybeChanged?.();
      } catch (err) {
        if (ticket !== inflightRef.current) return;
        const msg = invokeErrorMessage(err);
        setTurnError(msg);
      } finally {
        if (ticket === inflightRef.current) setBusy(false);
      }
    },
    [contextMode, ingestTurn, onInboxMaybeChanged, refreshActionLog],
  );

  const startPlaybookTurn = useCallback(
    (playbook: string, message: string) => {
      if (busy || !aiReady || confirmationActive) return;
      setEntries((prev) => [
        ...prev,
        { kind: "user", id: crypto.randomUUID(), text: message.trim() },
      ]);
      setComposer("");
      setTurnError(null);
      void runAgentSend(message.trim(), sessionId, playbook);
    },
    [aiReady, busy, confirmationActive, runAgentSend, sessionId],
  );

  const handleSend = useCallback(() => {
    if (busy || !aiReady || confirmationActive) return;
    const draft = trimComposerDraft(composer);
    const contentError = validateUserMessageContent(draft);
    if (contentError) {
      setTurnError(t(`assistantPage.validation.${contentError}`));
      return;
    }
    setEntries((prev) => [
      ...prev,
      { kind: "user", id: crypto.randomUUID(), text: draft.trim() },
    ]);
    setComposer("");
    setTurnError(null);
    void runAgentSend(draft.trim(), sessionId);
  }, [aiReady, busy, composer, confirmationActive, runAgentSend, sessionId, t]);

  const handleRetry = useCallback(() => {
    if (busy || !retryPayload) return;
    void runAgentSend(retryPayload.message, retryPayload.sessionId);
  }, [busy, retryPayload, runAgentSend]);

  const handleCancelRun = useCallback(async () => {
    const cancelledSession = sessionId;
    if (cancelledSession) {
      try {
        await agentCancel(cancelledSession);
      } catch {
        // Best-effort cancel.
      }
    }
    cancelledRunRef.current = true;
    setSessionId(null);
    setRetryPayload((prev) => (prev ? { ...prev, sessionId: null } : prev));
    setBusy(false);
    setTurnError(t("assistantPage.agent.cancelled"));
    await refreshActionLog();
  }, [refreshActionLog, sessionId, t]);

  const submitConfirmation = useCallback(async () => {
    if (!confirmation || busy) return;
    const decisions = confirmationToDecisions(
      confirmation.pending,
      confirmation.ui,
    );
    if (!decisions) return;
    const ticket = ++inflightRef.current;
    setBusy(true);
    setTurnError(null);
    try {
      const turn = await agentDecide(confirmation.sessionId, decisions);
      if (ticket !== inflightRef.current) return;
      setConfirmation(null);
      ingestTurn(turn);
      await refreshActionLog();
      onInboxMaybeChanged?.();
    } catch (err) {
      if (ticket !== inflightRef.current) return;
      setTurnError(invokeErrorMessage(err));
    } finally {
      if (ticket === inflightRef.current) setBusy(false);
    }
  }, [busy, confirmation, ingestTurn, onInboxMaybeChanged, refreshActionLog]);

  const handleUndo = useCallback(
    async (actionId: string) => {
      setActionUndoBusy(actionId);
      try {
        const result = await agentUndo(actionId);
        setUndoFlash((prev) => ({ ...prev, [actionId]: result.message }));
        if (result.ok) {
          setUndoneActionIds((prev) => new Set(prev).add(actionId));
        }
        await refreshActionLog();
      } catch (err) {
        setUndoFlash((prev) => ({
          ...prev,
          [actionId]: invokeErrorMessage(err),
        }));
      } finally {
        setActionUndoBusy(null);
      }
    },
    [refreshActionLog],
  );

  const handleMemoryUndo = useCallback(
    async (memoryId: string) => {
      const key = `memory:${memoryId}`;
      setActionUndoBusy(key);
      try {
        await memoryDelete(memoryId);
        setUndoneMemoryIds((prev) => new Set(prev).add(memoryId));
        setUndoFlash((prev) => ({
          ...prev,
          [key]: t("assistantPage.agent.memoryUndone"),
        }));
      } catch (err) {
        setUndoFlash((prev) => ({
          ...prev,
          [key]: invokeErrorMessage(err),
        }));
      } finally {
        setActionUndoBusy(null);
      }
    },
    [t],
  );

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

  const copyAssistantText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be unavailable.
    }
  };

  const clearConversation = async () => {
    if (sessionId) {
      try {
        await agentCancel(sessionId);
      } catch {
        // ignore
      }
    }
    setSessionId(null);
    setEntries([]);
    setComposer("");
    setTurnError(null);
    setConfirmation(null);
    setRetryPayload(null);
    setNewChatConfirmOpen(false);
    void refreshActionLog();
  };

  const requestNewChat = () => {
    if (!hasUserMessages && entries.length === 0) {
      void clearConversation();
      return;
    }
    setNewChatConfirmOpen(true);
  };

  const workingStep = useMemo(() => {
    if (!busy) return null;
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (entry?.kind === "segment") {
        return entry.segment.steps.length + 1;
      }
    }
    return 1;
  }, [busy, entries]);

  const composerLen = composer.length;
  const composerDisabled = busy || confirmationActive;
  const sendDisabled =
    composerDisabled ||
    isComposerEmpty(composer) ||
    composerLen > CHAT_MAX_CONTENT_CHARS;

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

  const contextTools = (
    <Stack gap="xs" className="ocos-assistant-tools">
      <Text size="sm" fw={600}>
        {t("assistantPage.contextLabel")}
      </Text>
      <SegmentedControl
        className="ocos-assistant-context-control"
        value={contextMode}
        onChange={(value) => setContextMode(value as ContextMode)}
        data={[
          { value: "none", label: t("assistantPage.contextNone") },
          { value: "profile", label: t("assistantPage.contextProfile") },
          { value: "all", label: t("assistantPage.contextAll") },
        ]}
        disabled={composerDisabled}
        fullWidth
      />
      <Button
        type="button"
        className="ocos-assistant-preview-btn"
        variant="default"
        size="xs"
        onClick={() => void openPreview()}
        disabled={composerDisabled}
      >
        {t("assistantPage.previewButton")}
      </Button>
      {contextMode !== "none" ? (
        <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
          {t("assistantPage.contextNotice", { host: disclosureHost })}
        </Text>
      ) : null}
      <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
        {t("assistantPage.toolsDisclosure", { host: disclosureHost })}
      </Text>
      <AgentActionsLog
        actions={actionLog}
        t={t}
        onUndo={(id) => void handleUndo(id)}
        undoBusyId={actionUndoBusy}
        opened={actionsOpen}
        onToggle={() => setActionsOpen((o) => !o)}
      />
      {!hasUserMessages && !busy && (
        <Stack gap="sm" align="flex-start" mt="xs">
          <Text size="sm" c="var(--ocos-text-muted)">
            {t("assistantPage.emptyHint")}
          </Text>
          <div className="ocos-assistant-prompt-chips">
            {SUGGESTED_PROMPT_KEYS.map((key) => (
              <Button
                key={key}
                type="button"
                className="ocos-assistant-prompt-chip"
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
          </div>
        </Stack>
      )}
      <Stack gap="xs" mt="xs">
        <Text size="sm" fw={600}>
          {t("assistantPage.playbooks.sectionTitle")}
        </Text>
        <div className="ocos-assistant-prompt-chips">
          {PLAYBOOK_CHIPS.map((chip) => (
            <Button
              key={chip.playbook}
              type="button"
              className="ocos-assistant-prompt-chip"
              variant="outline"
              size="xs"
              radius="xl"
              disabled={composerDisabled}
              onClick={() => {
                if ("needsJobAd" in chip && chip.needsJobAd) {
                  setJobAdDraft("");
                  setApplyModalOpen(true);
                  return;
                }
                const starterKey =
                  "starterKey" in chip ? chip.starterKey : undefined;
                if (starterKey) {
                  startPlaybookTurn(chip.playbook, t(starterKey));
                }
              }}
            >
              {t(chip.labelKey)}
            </Button>
          ))}
          {userSkills.length > 0 ? (
            <Menu position="bottom-start" withinPortal>
              <Menu.Target>
                <Button
                  type="button"
                  className="ocos-assistant-prompt-chip"
                  variant="outline"
                  size="xs"
                  radius="xl"
                  disabled={composerDisabled}
                >
                  {t("assistantPage.playbooks.moreSkills")}
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {userSkills.map((skill) => (
                  <Menu.Item
                    key={skill.name}
                    onClick={() => {
                      const message =
                        skill.description.trim() ||
                        t("assistantPage.playbooks.userSkillStarter", {
                          name: skill.name,
                        });
                      startPlaybookTurn(skill.name, message);
                    }}
                  >
                    {skill.name}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          ) : null}
        </div>
      </Stack>
      <Text size="xs" c="var(--ocos-text-muted)">
        {t("assistantPage.truthReminder")}
      </Text>
    </Stack>
  );

  return (
    <Stack gap="xl" className="ocos-page ocos-page--fill">
      <ConfirmationLiveAnnouncer
        message={
          confirmationActive
            ? t("assistantPage.agent.confirmationNeeded")
            : null
        }
      />
      <Hero
        greetingLine={greetingLine}
        headline={t("assistantPage.headline")}
        topSlot={topSlot}
        compact
      />

      <Box className="ocos-assistant-panel">
        <div className="ocos-assistant-layout">
          <div className="ocos-assistant-chat">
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
              className="ocos-assistant-log"
            >
              <Stack gap="sm">
                {entries.map((entry) => {
                  if (entry.kind === "user") {
                    return (
                      <Group
                        key={entry.id}
                        justify="flex-end"
                        align="flex-start"
                        wrap="nowrap"
                      >
                        <Box className="ocos-chat-bubble ocos-chat-bubble--user">
                          <Text
                            component="div"
                            size="sm"
                            dir="auto"
                            style={{
                              whiteSpace: "pre-wrap",
                              overflowWrap: "anywhere",
                            }}
                          >
                            {entry.text}
                          </Text>
                        </Box>
                      </Group>
                    );
                  }
                  const showConfirm =
                    confirmation?.segmentId === entry.id &&
                    confirmation.pending.length > 0;
                  return (
                    <Group
                      key={entry.id}
                      justify="flex-start"
                      align="flex-start"
                      wrap="nowrap"
                    >
                      <Box style={{ maxWidth: "min(100%, 900px)", flex: 1 }}>
                        <AgentSegmentBlock
                          segment={entry.segment}
                          disclosureHost={disclosureHost}
                          t={t}
                          onNavigate={onNavigate}
                          onPreviewCv={onPreviewCv}
                          onUndoTool={(id) => void handleUndo(id)}
                          onUndoMemory={(id) => void handleMemoryUndo(id)}
                          undoneActionIds={undoneActionIds}
                          undoneMemoryIds={undoneMemoryIds}
                          undoFlash={undoFlash}
                        />
                        {entry.segment.reply ? (
                          <Group justify="flex-end" mt={6}>
                            <Button
                              type="button"
                              variant="subtle"
                              size="compact-xs"
                              onClick={() => {
                                const text = entry.segment.reply;
                                if (text) void copyAssistantText(text);
                              }}
                            >
                              {t("assistantPage.copy")}
                            </Button>
                          </Group>
                        ) : null}
                        {showConfirm && confirmation ? (
                          <Box mt="md">
                            <AgentConfirmationPanel
                              pending={confirmation.pending}
                              state={confirmation.ui}
                              t={t}
                              firstApproveRef={firstApproveRef}
                              submitBusy={busy}
                              onChangeState={(ui) =>
                                setConfirmation((c) => (c ? { ...c, ui } : c))
                              }
                              onSubmit={() => void submitConfirmation()}
                            />
                          </Box>
                        ) : null}
                      </Box>
                    </Group>
                  );
                })}

                {busy && (
                  <Group gap="sm" role="status" wrap="wrap">
                    <Loader size="sm" />
                    <Text size="sm" c="var(--ocos-text-muted)">
                      {t("assistantPage.agent.working", {
                        step: formatNumber(workingStep ?? 1, language),
                        seconds: formatNumber(elapsedSec, language),
                      })}
                    </Text>
                    <Button
                      type="button"
                      variant="outline"
                      size="compact-xs"
                      onClick={() => void handleCancelRun()}
                    >
                      {t("assistantPage.agent.cancelRun")}
                    </Button>
                  </Group>
                )}
                <div ref={logEndRef} />
              </Stack>
            </Box>

            {turnError && (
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
                  <Text size="sm" style={{ flex: 1 }} dir="auto">
                    {turnError}
                  </Text>
                  {retryPayload ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleRetry}
                      disabled={busy}
                    >
                      {t("assistantPage.retry")}
                    </Button>
                  ) : null}
                </Group>
              </Alert>
            )}
          </div>

          {contextTools}

          <div className="ocos-assistant-composer">
            <Textarea
              ref={composerRef}
              label={t("assistantPage.composerLabel")}
              placeholder={
                confirmationActive
                  ? t("assistantPage.agent.waitingDecision")
                  : undefined
              }
              value={composer}
              onChange={(e) =>
                setComposer(trimComposerDraft(e.currentTarget.value))
              }
              onKeyDown={handleComposerKeyDown}
              dir="auto"
              autosize
              minRows={3}
              maxRows={10}
              disabled={composerDisabled}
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
                loading={busy && !confirmationActive}
              >
                {t("assistantPage.send")}
              </Button>
            </Group>
          </div>
        </div>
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
        onConfirm={() => void clearConversation()}
        onClose={() => setNewChatConfirmOpen(false)}
      />

      <Modal
        opened={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        title={t("assistantPage.playbooks.applyModalTitle")}
        size="lg"
        radius="lg"
        styles={modalSurface}
      >
        <Stack gap="md">
          <Text size="sm" c="var(--ocos-text-muted)">
            {t("assistantPage.playbooks.applyModalHint")}
          </Text>
          <Textarea
            label={t("assistantPage.playbooks.applyModalLabel")}
            value={jobAdDraft}
            onChange={(e) => setJobAdDraft(e.currentTarget.value)}
            autosize
            minRows={8}
            dir="auto"
          />
          <Group justify="flex-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setApplyModalOpen(false)}
            >
              {t("assistantPage.newChatCancel")}
            </Button>
            <Button
              type="button"
              disabled={!jobAdDraft.trim() || busy}
              onClick={() => {
                const ad = jobAdDraft.trim();
                setApplyModalOpen(false);
                startPlaybookTurn(
                  "apply",
                  `${t("assistantPage.playbooks.apply")}\n\n${ad}`,
                );
              }}
            >
              {t("assistantPage.playbooks.applyModalSend")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
