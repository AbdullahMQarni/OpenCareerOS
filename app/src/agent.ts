import type {
  AgentDecision,
  AgentStep,
  AgentTurn,
  AgentUsage,
  PendingCall,
  UiAction,
} from "./api";
import { ACTION_PAGES, type ActionPage } from "./richOutput/schema";

export type DisplayStepItem =
  | { kind: "text"; text: string }
  | { kind: "block"; step: Extract<AgentStep, { kind: "block" }> }
  | { kind: "tool"; step: Extract<AgentStep, { kind: "tool" }> };

/** Ordered render units from an agent turn's `steps`. */
export function turnStepsToDisplayItems(steps: AgentStep[]): DisplayStepItem[] {
  return steps.map((step) => {
    if (step.kind === "text") return { kind: "text", text: step.text };
    if (step.kind === "block") return { kind: "block", step };
    return { kind: "tool", step };
  });
}

export interface TurnSegmentView {
  steps: DisplayStepItem[];
  reply: string | null;
  usage: AgentUsage;
  model: string;
  host: string;
  status: AgentTurn["status"];
  error: string | null;
  pending: PendingCall[];
  dataShared: string[];
  toolsAvailable: boolean;
}

/** Slice of a turn used for chat log rendering. */
export function reduceTurnToSegment(turn: AgentTurn): TurnSegmentView {
  return {
    steps: turnStepsToDisplayItems(turn.steps),
    reply: turn.reply,
    usage: turn.usage,
    model: turn.model,
    host: turn.host,
    toolsAvailable: turn.tools_available !== false,
    status: turn.status,
    error: turn.error,
    pending: turn.pending,
    dataShared: turn.data_shared ?? [],
  };
}

export function isAllowedUiActionPage(page: string): page is ActionPage {
  return (ACTION_PAGES as readonly string[]).includes(page);
}

export function resolveUiActionPage(ui: UiAction): ActionPage | null {
  if (ui.type !== "open_page") return null;
  return isAllowedUiActionPage(ui.page) ? ui.page : null;
}

export function isPreviewCvAction(
  ui: UiAction | null | undefined,
): ui is Extract<UiAction, { type: "preview_cv" }> {
  return ui?.type === "preview_cv" && typeof ui.cv_id === "string";
}

export interface UsageLineLabels {
  via: string;
  rounds: string;
  toolCalls: string;
  tokens: string;
  tokensUnknown: string;
}

function formatTokenCount(
  input: number | null,
  output: number | null,
  labels: Pick<UsageLineLabels, "tokens" | "tokensUnknown">,
): string {
  if (input === null && output === null) return labels.tokensUnknown;
  const total = (input ?? 0) + (output ?? 0);
  return labels.tokens.replace("{{count}}", String(total));
}

/** Budget transparency line under assistant replies. */
export function summarizeUsageLine(
  model: string,
  host: string,
  usage: AgentUsage,
  labels: UsageLineLabels,
): string {
  const tokenPart = formatTokenCount(
    usage.input_tokens,
    usage.output_tokens,
    labels,
  );
  return `${model} ${labels.via} ${host} · ${labels.rounds.replace("{{count}}", String(usage.rounds))} · ${labels.toolCalls.replace("{{count}}", String(usage.calls))} · ${tokenPart}`;
}

export function buildDecisionsPayload(
  pending: PendingCall[],
  perCall: Record<string, boolean>,
): AgentDecision[] | null {
  const decisions: AgentDecision[] = [];
  for (const call of pending) {
    const approve = perCall[call.call_id];
    if (approve === undefined) return null;
    decisions.push({ call_id: call.call_id, approve });
  }
  return decisions;
}

export function decisionsFromApproveAll(
  pending: PendingCall[],
): AgentDecision[] {
  return pending.map((call) => ({ call_id: call.call_id, approve: true }));
}

export function decisionsFromDenyAll(pending: PendingCall[]): AgentDecision[] {
  return pending.map((call) => ({ call_id: call.call_id, approve: false }));
}

export type PerCallDecision = "pending" | "approved" | "denied";

export interface ConfirmationUiState {
  perCall: Record<string, PerCallDecision>;
  /** Destructive approve: first click arms, second commits to approved. */
  destructiveArmed: Record<string, boolean>;
}

export function initConfirmationState(
  pending: PendingCall[],
): ConfirmationUiState {
  const perCall: Record<string, PerCallDecision> = {};
  for (const call of pending) {
    perCall[call.call_id] = "pending";
  }
  return { perCall, destructiveArmed: {} };
}

export function applyDenyCall(
  state: ConfirmationUiState,
  callId: string,
): ConfirmationUiState {
  return {
    perCall: { ...state.perCall, [callId]: "denied" },
    destructiveArmed: { ...state.destructiveArmed, [callId]: false },
  };
}

export function applyApproveCall(
  state: ConfirmationUiState,
  call: PendingCall,
): ConfirmationUiState {
  if (call.risk === "destructive") {
    if (!state.destructiveArmed[call.call_id]) {
      return {
        ...state,
        destructiveArmed: { ...state.destructiveArmed, [call.call_id]: true },
      };
    }
    return {
      perCall: { ...state.perCall, [call.call_id]: "approved" },
      destructiveArmed: state.destructiveArmed,
    };
  }
  return {
    perCall: { ...state.perCall, [call.call_id]: "approved" },
    destructiveArmed: state.destructiveArmed,
  };
}

export function applyApproveAll(
  state: ConfirmationUiState,
  pending: PendingCall[],
): ConfirmationUiState {
  const perCall = { ...state.perCall };
  for (const call of pending) {
    if (call.risk === "destructive") continue;
    perCall[call.call_id] = "approved";
  }
  return { perCall, destructiveArmed: { ...state.destructiveArmed } };
}

export function applyDenyAll(state: ConfirmationUiState): ConfirmationUiState {
  const perCall = { ...state.perCall };
  const destructiveArmed = { ...state.destructiveArmed };
  for (const id of Object.keys(perCall)) {
    perCall[id] = "denied";
    destructiveArmed[id] = false;
  }
  return { perCall, destructiveArmed };
}

export function confirmationReadyToSubmit(
  pending: PendingCall[],
  state: ConfirmationUiState,
): boolean {
  for (const call of pending) {
    const decision = state.perCall[call.call_id];
    if (decision === "pending") return false;
    if (
      decision === "approved" &&
      call.risk === "destructive" &&
      !state.destructiveArmed[call.call_id]
    ) {
      return false;
    }
  }
  return pending.length > 0;
}

export function confirmationToDecisions(
  pending: PendingCall[],
  state: ConfirmationUiState,
): AgentDecision[] | null {
  if (!confirmationReadyToSubmit(pending, state)) return null;
  return pending.map((call) => ({
    call_id: call.call_id,
    approve: state.perCall[call.call_id] === "approved",
  }));
}

export function destructiveApproveNeedsConfirm(
  call: PendingCall,
  state: ConfirmationUiState,
): boolean {
  return (
    call.risk === "destructive" &&
    state.destructiveArmed[call.call_id] === true &&
    state.perCall[call.call_id] !== "approved"
  );
}
