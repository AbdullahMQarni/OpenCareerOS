import { describe, expect, test } from "vitest";
import {
  applyApproveAll,
  applyApproveCall,
  applyDenyAll,
  applyDenyCall,
  buildDecisionsPayload,
  confirmationReadyToSubmit,
  confirmationToDecisions,
  decisionsFromApproveAll,
  decisionsFromDenyAll,
  destructiveApproveNeedsConfirm,
  initConfirmationState,
  isAllowedUiActionPage,
  reduceTurnToSegment,
  resolveUiActionPage,
  summarizeUsageLine,
  turnStepsToDisplayItems,
} from "./agent";
import type { AgentStep, AgentTurn, PendingCall } from "./api";

const usageLabels = {
  via: "via",
  rounds: "{{count}} model rounds",
  toolCalls: "{{count}} tool calls",
  tokens: "{{count}} tokens",
  tokensUnknown: "tokens unknown",
};

function sampleTurn(partial: Partial<AgentTurn> = {}): AgentTurn {
  return {
    session_id: "sess-1",
    status: "done",
    steps: [],
    pending: [],
    reply: "Hello",
    error: null,
    usage: {
      rounds: 2,
      calls: 3,
      input_tokens: 100,
      output_tokens: 50,
    },
    model: "gpt-test",
    host: "api.example.com",
    ...partial,
  };
}

describe("turnStepsToDisplayItems", () => {
  test("maps text and tool steps", () => {
    const steps: AgentStep[] = [
      { kind: "text", text: "Planning…" },
      {
        kind: "tool",
        call_id: "c1",
        tool: "list_applications",
        label: "List applications",
        args_summary: "{}",
        status: "ok",
        result_summary: "3 rows",
        action_id: null,
        ui_action: null,
      },
    ];
    expect(turnStepsToDisplayItems(steps)).toHaveLength(2);
    expect(turnStepsToDisplayItems(steps)[1]?.kind).toBe("tool");
  });

  test("maps block steps", () => {
    const steps: AgentStep[] = [
      {
        kind: "block",
        block: { type: "stats", items: [{ label: "A", value: 1 }] },
        source_tool: "application_stats",
      },
    ];
    expect(turnStepsToDisplayItems(steps)[0]?.kind).toBe("block");
  });
});

describe("reduceTurnToSegment", () => {
  test("carries pending and error from turn", () => {
    const pending: PendingCall[] = [
      {
        call_id: "p1",
        tool: "create_application",
        label: "Create",
        risk: "write",
        summary: "Add ACME",
        changes: [],
      },
    ];
    const seg = reduceTurnToSegment(
      sampleTurn({
        status: "needs_confirmation",
        reply: null,
        pending,
      }),
    );
    expect(seg.pending).toEqual(pending);
    expect(seg.reply).toBeNull();
  });
});

describe("ui_action pages", () => {
  test("allow-list matches navigation pages", () => {
    expect(isAllowedUiActionPage("cvs")).toBe(true);
    expect(isAllowedUiActionPage("secret")).toBe(false);
    expect(
      resolveUiActionPage({ type: "open_page", page: "applications" }),
    ).toBe("applications");
    expect(resolveUiActionPage({ type: "open_page", page: "settings" })).toBe(
      "settings",
    );
  });
});

describe("summarizeUsageLine", () => {
  test("includes model, host, rounds, calls, tokens", () => {
    const line = summarizeUsageLine(
      "m",
      "host",
      {
        rounds: 1,
        calls: 2,
        input_tokens: 10,
        output_tokens: 5,
      },
      usageLabels,
    );
    expect(line).toContain("m");
    expect(line).toContain("host");
    expect(line).toContain("15 tokens");
  });

  test("unknown tokens when null", () => {
    const line = summarizeUsageLine(
      "m",
      "h",
      {
        rounds: 0,
        calls: 0,
        input_tokens: null,
        output_tokens: null,
      },
      usageLabels,
    );
    expect(line).toContain("tokens unknown");
  });
});

describe("buildDecisionsPayload", () => {
  test("requires every pending call", () => {
    const pending: PendingCall[] = [
      {
        call_id: "a",
        tool: "t",
        label: "l",
        risk: "write",
        summary: "s",
        changes: [],
      },
      {
        call_id: "b",
        tool: "t",
        label: "l",
        risk: "write",
        summary: "s",
        changes: [],
      },
    ];
    expect(buildDecisionsPayload(pending, { a: true })).toBeNull();
    expect(buildDecisionsPayload(pending, { a: true, b: false })).toEqual([
      { call_id: "a", approve: true },
      { call_id: "b", approve: false },
    ]);
  });

  test("bulk approve/deny helpers", () => {
    const pending: PendingCall[] = [
      {
        call_id: "x",
        tool: "t",
        label: "l",
        risk: "destructive",
        summary: "s",
        changes: [],
      },
    ];
    expect(decisionsFromApproveAll(pending)).toEqual([
      { call_id: "x", approve: true },
    ]);
    expect(decisionsFromDenyAll(pending)).toEqual([
      { call_id: "x", approve: false },
    ]);
  });
});

describe("confirmation state machine", () => {
  const pending: PendingCall[] = [
    {
      call_id: "w",
      tool: "update",
      label: "Update",
      risk: "write",
      summary: "patch",
      changes: [{ field: "status", before: "a", after: "b" }],
    },
    {
      call_id: "d",
      tool: "delete",
      label: "Delete",
      risk: "destructive",
      summary: "remove",
      changes: [],
    },
  ];

  test("write approve in one step; destructive needs two", () => {
    const writeCall = pending[0];
    const deleteCall = pending[1];
    expect(writeCall).toBeDefined();
    expect(deleteCall).toBeDefined();
    if (!writeCall || !deleteCall) return;

    let state = initConfirmationState(pending);
    expect(confirmationReadyToSubmit(pending, state)).toBe(false);

    state = applyApproveCall(state, writeCall);
    expect(state.perCall.w).toBe("approved");
    expect(confirmationReadyToSubmit(pending, state)).toBe(false);

    state = applyApproveCall(state, deleteCall);
    expect(destructiveApproveNeedsConfirm(deleteCall, state)).toBe(true);
    expect(confirmationReadyToSubmit(pending, state)).toBe(false);

    state = applyApproveCall(state, deleteCall);
    expect(state.perCall.d).toBe("approved");
    expect(confirmationReadyToSubmit(pending, state)).toBe(true);
    expect(confirmationToDecisions(pending, state)).toEqual([
      { call_id: "w", approve: true },
      { call_id: "d", approve: true },
    ]);
  });

  test("deny and approve all / deny all", () => {
    let state = initConfirmationState(pending);
    state = applyDenyCall(state, "w");
    expect(state.perCall.w).toBe("denied");

    state = initConfirmationState(pending);
    state = applyApproveAll(state, pending);
    expect(state.perCall.w).toBe("approved");
    expect(state.perCall.d).toBe("pending");
    expect(confirmationReadyToSubmit(pending, state)).toBe(false);

    state = initConfirmationState(pending);
    state = applyDenyAll(state);
    expect(confirmationToDecisions(pending, state)).toEqual([
      { call_id: "w", approve: false },
      { call_id: "d", approve: false },
    ]);
  });

  test("approve all skips destructive calls", () => {
    const onlyDestructive: PendingCall[] = [
      {
        call_id: "d",
        tool: "delete",
        label: "Delete",
        risk: "destructive",
        summary: "remove",
        changes: [],
      },
    ];
    let state = initConfirmationState(onlyDestructive);
    state = applyApproveAll(state, onlyDestructive);
    expect(state.perCall.d).toBe("pending");
    expect(state.destructiveArmed.d).toBeUndefined();
    expect(confirmationReadyToSubmit(onlyDestructive, state)).toBe(false);
  });
});

describe("reduceTurnToSegment data_shared", () => {
  test("maps optional data_shared", () => {
    const seg = reduceTurnToSegment(
      sampleTurn({ data_shared: ["Applications (3)", "Skills (12)"] }),
    );
    expect(seg.dataShared).toEqual(["Applications (3)", "Skills (12)"]);
  });

  test("defaults data_shared to empty", () => {
    expect(reduceTurnToSegment(sampleTurn()).dataShared).toEqual([]);
  });
});
