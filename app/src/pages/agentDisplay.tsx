import {
  Badge,
  Box,
  Button,
  Collapse,
  Group,
  Paper,
  Stack,
  Table,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import type { TFunction } from "i18next";
import { type RefObject, useEffect, useId } from "react";
import type { ConfirmationUiState } from "../agent";
import {
  applyApproveAll,
  applyApproveCall,
  applyDenyAll,
  applyDenyCall,
  confirmationReadyToSubmit,
  type DisplayStepItem,
  destructiveApproveNeedsConfirm,
  isPreviewCvAction,
  resolveUiActionPage,
  summarizeUsageLine,
  type TurnSegmentView,
} from "../agent";
import type { AgentAction, AgentStep, PendingCall } from "../api";
import { BlockView } from "../richOutput/Blocks";
import { RichMessage } from "../richOutput/RichMessage";
import type { ActionPage } from "../richOutput/schema";
import { validateBlock } from "../richOutput/schema";

const TOOL_STATUS_ICON: Record<"ok" | "denied" | "error", string> = {
  ok: "✓",
  denied: "⊘",
  error: "⚠",
};

function ToolStepCard({
  step,
  disclosureHost,
  t,
  onNavigate,
  onPreviewCv,
  onUndo,
  onMemoryUndo,
  undoDisabled,
  undoMessage,
}: {
  step: Extract<AgentStep, { kind: "tool" }>;
  disclosureHost: string;
  t: TFunction;
  onNavigate: (page: ActionPage) => void;
  onPreviewCv?: (cvId: string) => void;
  onUndo?: (actionId: string) => void;
  onMemoryUndo?: (memoryId: string) => void;
  undoDisabled?: boolean;
  undoMessage?: string | null;
}) {
  const [detailsOpen, { toggle: toggleDetails }] = useDisclosure(false);
  const label = t(step.label, { defaultValue: step.label });
  const page = step.ui_action ? resolveUiActionPage(step.ui_action) : null;
  const previewCv = isPreviewCvAction(step.ui_action ?? undefined);

  return (
    <Paper
      withBorder
      radius="md"
      p="sm"
      className="ocos-agent-tool-card"
      data-status={step.status}
    >
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <Text span aria-hidden style={{ fontSize: "1.1rem", lineHeight: 1.2 }}>
          {TOOL_STATUS_ICON[step.status]}
        </Text>
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          <Group gap="xs" wrap="wrap">
            <Text size="sm" fw={600} dir="auto">
              {label}
            </Text>
            {step.sent_to_provider ? (
              <Badge size="xs" variant="outline" color="gray">
                {t("assistantPage.agent.sentToHost", { host: disclosureHost })}
              </Badge>
            ) : null}
          </Group>
          {step.args_summary ? (
            <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
              {step.args_summary}
            </Text>
          ) : null}
          {step.result_summary ? (
            <Text size="xs" dir="auto">
              {step.result_summary}
            </Text>
          ) : null}
          <Group gap="xs">
            {step.action_id && onUndo ? (
              <Button
                type="button"
                variant="light"
                size="compact-xs"
                disabled={undoDisabled}
                onClick={() => {
                  if (step.action_id) onUndo(step.action_id);
                }}
              >
                {t("assistantPage.agent.undo")}
              </Button>
            ) : null}
            {previewCv && onPreviewCv ? (
              <Button
                type="button"
                variant="default"
                size="compact-xs"
                onClick={() => {
                  const ui = step.ui_action;
                  if (ui?.type === "preview_cv") onPreviewCv(ui.cv_id);
                }}
              >
                {t("assistantPage.agent.openCvPreview")}
              </Button>
            ) : null}
            {page ? (
              <Button
                type="button"
                variant="default"
                size="compact-xs"
                onClick={() => onNavigate(page)}
              >
                {t("assistantPage.agent.openPage", {
                  page: t(`nav.${page}`),
                })}
              </Button>
            ) : null}
            <UnstyledButton
              type="button"
              onClick={toggleDetails}
              style={{ fontSize: "12px", color: "var(--ocos-text-muted)" }}
            >
              {detailsOpen
                ? t("assistantPage.agent.hideDetails")
                : t("assistantPage.agent.showDetails")}
            </UnstyledButton>
          </Group>
          <Collapse in={detailsOpen}>
            <Box
              component="pre"
              dir="ltr"
              mt="xs"
              style={{
                margin: 0,
                fontSize: "11px",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {step.tool}
              {"\n"}
              {step.call_id}
            </Box>
          </Collapse>
          {undoMessage ? (
            <Text size="xs" c="var(--ocos-text-muted)" dir="auto" role="status">
              {undoMessage}
            </Text>
          ) : null}
          {step.tool === "remember" &&
          step.status === "ok" &&
          step.memory_id &&
          onMemoryUndo ? (
            <Group gap="xs" mt={4} role="status">
              <Text size="xs" dir="auto">
                {t("assistantPage.agent.memoryUpdated")}
              </Text>
              <Button
                type="button"
                variant="light"
                size="compact-xs"
                disabled={undoDisabled}
                onClick={() => onMemoryUndo(step.memory_id as string)}
              >
                {t("assistantPage.agent.undo")}
              </Button>
            </Group>
          ) : null}
        </Stack>
      </Group>
    </Paper>
  );
}

function DataSharedList({ items, t }: { items: string[]; t: TFunction }) {
  if (items.length === 0) return null;
  return (
    <Stack gap={4} mt="xs">
      <Text size="xs" fw={600} c="var(--ocos-text-muted)">
        {t("assistantPage.agent.dataSharedTitle")}
      </Text>
      <Box component="ul" m={0} pl="1.1rem" style={{ fontSize: "12px" }}>
        {items.map((line) => (
          <li key={line} dir="auto" style={{ marginBottom: 4 }}>
            {line}
          </li>
        ))}
      </Box>
    </Stack>
  );
}

function UsageFooter({
  segment,
  t,
}: {
  segment: TurnSegmentView;
  t: TFunction;
}) {
  const line = summarizeUsageLine(segment.model, segment.host, segment.usage, {
    via: t("assistantPage.agent.usageVia"),
    rounds: t("assistantPage.agent.usageRounds"),
    toolCalls: t("assistantPage.agent.usageToolCalls"),
    tokens: t("assistantPage.agent.usageTokens"),
    tokensUnknown: t("assistantPage.agent.usageTokensUnknown"),
  });
  return (
    <>
      {!segment.toolsAvailable && (
        <Text size="xs" c="var(--ocos-text-muted)" mt={4} dir="auto">
          {t("assistantPage.agent.chatOnly")}
        </Text>
      )}
      <Text size="xs" c="var(--ocos-text-muted)" mt={4} dir="ltr">
        {line}
      </Text>
    </>
  );
}

function BlockStepCard({
  step,
  t,
  onNavigate,
}: {
  step: Extract<AgentStep, { kind: "block" }>;
  t: TFunction;
  onNavigate: (page: ActionPage) => void;
}) {
  const block = validateBlock(step.block);
  if (!block) {
    return (
      <Text size="sm" c="var(--ocos-text-muted)" dir="auto">
        {t("assistantPage.agent.blockInvalid")}
      </Text>
    );
  }
  return <BlockView block={block} onNavigate={onNavigate} trustAppData />;
}

export function AgentSegmentBlock({
  segment,
  disclosureHost,
  t,
  onNavigate,
  onPreviewCv,
  onUndoTool,
  onUndoMemory,
  undoneActionIds,
  undoneMemoryIds,
  undoFlash,
}: {
  segment: TurnSegmentView;
  disclosureHost: string;
  t: TFunction;
  onNavigate: (page: ActionPage) => void;
  onPreviewCv?: (cvId: string) => void;
  onUndoTool?: (actionId: string) => void;
  onUndoMemory?: (memoryId: string) => void;
  undoneActionIds: Set<string>;
  undoneMemoryIds: Set<string>;
  undoFlash: Record<string, string>;
}) {
  const items: DisplayStepItem[] = segment.steps;

  return (
    <Stack gap="sm" className="ocos-chat-bubble ocos-chat-bubble--assistant">
      {items.map((item) => {
        if (item.kind === "text") {
          const textKey = `text-${item.text.length}-${item.text.slice(0, 48)}`;
          return (
            <RichMessage
              key={textKey}
              text={item.text}
              onNavigate={onNavigate}
            />
          );
        }
        if (item.kind === "block") {
          return (
            <BlockStepCard
              key={`blk-${item.step.source_tool}`}
              step={item.step}
              t={t}
              onNavigate={onNavigate}
            />
          );
        }
        const actionId = item.step.action_id;
        const memoryId = item.step.memory_id;
        return (
          <ToolStepCard
            key={item.step.call_id}
            step={item.step}
            disclosureHost={disclosureHost}
            t={t}
            onNavigate={onNavigate}
            onPreviewCv={onPreviewCv}
            onUndo={onUndoTool}
            onMemoryUndo={onUndoMemory}
            undoDisabled={
              actionId
                ? undoneActionIds.has(actionId)
                : memoryId
                  ? undoneMemoryIds.has(memoryId)
                  : false
            }
            undoMessage={
              actionId
                ? undoFlash[actionId]
                : memoryId
                  ? undoFlash[`memory:${memoryId}`]
                  : null
            }
          />
        );
      })}
      {segment.reply ? (
        <>
          <RichMessage text={segment.reply} onNavigate={onNavigate} />
          <DataSharedList items={segment.dataShared} t={t} />
          <UsageFooter segment={segment} t={t} />
        </>
      ) : null}
      {segment.status === "done" &&
      !segment.reply &&
      segment.steps.length > 0 ? (
        <UsageFooter segment={segment} t={t} />
      ) : null}
    </Stack>
  );
}

function ChangeTable({
  changes,
  t,
}: {
  changes: PendingCall["changes"];
  t: TFunction;
}) {
  // Hide rows that change nothing (e.g. empty optional fields on a create).
  const rows = changes.filter(
    (row) => (row.before ?? "") !== (row.after ?? ""),
  );
  if (rows.length === 0) return null;
  return (
    <Table
      withTableBorder
      withColumnBorders
      striped
      horizontalSpacing="xs"
      verticalSpacing="xs"
      fz="xs"
    >
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{t("assistantPage.agent.changeField")}</Table.Th>
          <Table.Th>{t("assistantPage.agent.changeBefore")}</Table.Th>
          <Table.Th aria-hidden>→</Table.Th>
          <Table.Th>{t("assistantPage.agent.changeAfter")}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => (
          <Table.Tr key={row.field}>
            <Table.Td dir="auto">
              {t(`assistantPage.agent.fields.${row.field}`, {
                defaultValue: row.field.replace(/_/g, " "),
              })}
            </Table.Td>
            <Table.Td dir="auto">{row.before ?? "—"}</Table.Td>
            <Table.Td aria-hidden>→</Table.Td>
            <Table.Td dir="auto">{row.after ?? "—"}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

export function AgentConfirmationPanel({
  pending,
  state,
  t,
  onChangeState,
  onSubmit,
  submitBusy,
  firstApproveRef,
}: {
  pending: PendingCall[];
  state: ConfirmationUiState;
  t: TFunction;
  onChangeState: (next: ConfirmationUiState) => void;
  onSubmit: () => void;
  submitBusy: boolean;
  firstApproveRef: RefObject<HTMLButtonElement | null>;
}) {
  const groupLabelId = useId();

  return (
    <Stack gap="md" role="group" aria-labelledby={groupLabelId}>
      <Text id={groupLabelId} size="sm" fw={700}>
        {t("assistantPage.agent.confirmTitle")}
      </Text>
      {pending.map((call, index) => {
        const titleId = `${groupLabelId}-${call.call_id}`;
        const label = t(call.label, { defaultValue: call.label });
        const needsConfirm = destructiveApproveNeedsConfirm(call, state);
        const approved = state.perCall[call.call_id] === "approved";
        const denied = state.perCall[call.call_id] === "denied";
        return (
          <Paper
            key={call.call_id}
            withBorder
            radius="md"
            p="md"
            role="group"
            aria-labelledby={titleId}
          >
            <Stack gap="sm">
              <Group justify="space-between" wrap="wrap">
                <Text id={titleId} size="sm" fw={600} dir="auto">
                  {label}
                </Text>
                <Badge
                  color={call.risk === "destructive" ? "red" : "yellow"}
                  variant="light"
                >
                  {call.risk === "destructive"
                    ? t("assistantPage.agent.riskDestructive")
                    : t("assistantPage.agent.riskWrite")}
                </Badge>
              </Group>
              <Text size="sm" dir="auto">
                {call.summary}
              </Text>
              <ChangeTable changes={call.changes} t={t} />
              <Group gap="sm">
                <Button
                  ref={index === 0 ? firstApproveRef : undefined}
                  type="button"
                  size="xs"
                  color={call.risk === "destructive" ? "red" : undefined}
                  variant={approved ? "filled" : "light"}
                  onClick={() => onChangeState(applyApproveCall(state, call))}
                >
                  {needsConfirm
                    ? t("assistantPage.agent.confirmDelete")
                    : t("assistantPage.agent.approve")}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={denied ? "filled" : "light"}
                  color="gray"
                  onClick={() =>
                    onChangeState(applyDenyCall(state, call.call_id))
                  }
                >
                  {t("assistantPage.agent.deny")}
                </Button>
              </Group>
            </Stack>
          </Paper>
        );
      })}
      <Group gap="sm" wrap="wrap">
        <Button
          type="button"
          size="sm"
          variant="light"
          onClick={() => onChangeState(applyApproveAll(state, pending))}
        >
          {t("assistantPage.agent.approveAll")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="light"
          color="gray"
          onClick={() => onChangeState(applyDenyAll(state))}
        >
          {t("assistantPage.agent.denyAll")}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={onSubmit}
          loading={submitBusy}
          disabled={!confirmationReadyToSubmit(pending, state)}
        >
          {t("assistantPage.agent.submitDecisions")}
        </Button>
      </Group>
    </Stack>
  );
}

export function AgentActionsLog({
  actions,
  t,
  onUndo,
  undoBusyId,
  opened,
  onToggle,
}: {
  actions: AgentAction[];
  t: TFunction;
  onUndo: (id: string) => void;
  undoBusyId: string | null;
  opened: boolean;
  onToggle: () => void;
}) {
  return (
    <Stack gap="xs" className="ocos-agent-actions-log">
      <UnstyledButton
        type="button"
        onClick={onToggle}
        style={{ textAlign: "start" }}
        aria-expanded={opened}
      >
        <Text size="sm" fw={600}>
          {opened
            ? t("assistantPage.agent.actionsHide")
            : t("assistantPage.agent.actionsShow")}
        </Text>
      </UnstyledButton>
      <Collapse in={opened}>
        <Stack gap="xs">
          {actions.length === 0 ? (
            <Text size="xs" c="var(--ocos-text-muted)">
              {t("assistantPage.agent.actionsEmpty")}
            </Text>
          ) : (
            actions.map((action) => {
              const label = t(action.label, { defaultValue: action.label });
              return (
                <Paper key={action.id} withBorder radius="sm" p="xs">
                  <Text size="xs" c="var(--ocos-text-muted)" dir="ltr">
                    {formatActionTime(action.at)}
                  </Text>
                  <Text size="sm" fw={600} dir="auto">
                    {label}
                  </Text>
                  <Text size="xs" dir="auto">
                    {action.summary}
                  </Text>
                  <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                    {action.source}
                  </Text>
                  {action.undoable && !action.undone ? (
                    <Button
                      type="button"
                      size="compact-xs"
                      variant="light"
                      mt={4}
                      loading={undoBusyId === action.id}
                      onClick={() => onUndo(action.id)}
                    >
                      {t("assistantPage.agent.undo")}
                    </Button>
                  ) : null}
                  {action.undone ? (
                    <Text size="xs" c="var(--ocos-text-muted)">
                      {t("assistantPage.agent.undone")}
                    </Text>
                  ) : null}
                </Paper>
              );
            })
          )}
        </Stack>
      </Collapse>
    </Stack>
  );
}

export function useFocusFirstApprove(
  active: boolean,
  ref: RefObject<HTMLButtonElement | null>,
) {
  useEffect(() => {
    if (active) {
      ref.current?.focus();
    }
  }, [active, ref]);
}

export function ConfirmationLiveAnnouncer({
  message,
}: {
  message: string | null;
}) {
  return (
    <Box
      role="status"
      aria-live="assertive"
      aria-atomic
      style={{
        position: "absolute",
        width: 1,
        height: 1,
        overflow: "hidden",
        clip: "rect(0,0,0,0)",
      }}
    >
      {message}
    </Box>
  );
}

function formatActionTime(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime())
    ? at
    : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
