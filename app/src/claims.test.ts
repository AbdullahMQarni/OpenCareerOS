import { describe, expect, test } from "vitest";
import type { CvClaim } from "./api";
import {
  claimsNeedReview,
  claimValidatorSupported,
  editedTextOrClaim,
  mergeClaimAfterDecide,
  pendingClaims,
} from "./claims";

function sampleClaim(partial: Partial<CvClaim> = {}): CvClaim {
  return {
    id: "c1",
    item_kind: "achievement",
    item_id: "a1",
    item_title: "Item",
    text: "Increased sales by 20%",
    evidence: [],
    status: "pending",
    checks: { ok: true, unsupported: [], evidence_ok: true },
    ...partial,
  };
}

describe("claimsNeedReview", () => {
  test("true when any pending", () => {
    expect(claimsNeedReview([sampleClaim()])).toBe(true);
    expect(claimsNeedReview([sampleClaim({ status: "accepted" })])).toBe(false);
    expect(
      pendingClaims([sampleClaim(), sampleClaim({ id: "c2" })]),
    ).toHaveLength(2);
  });
});

describe("claimValidatorSupported", () => {
  test("requires ok and evidence_ok", () => {
    expect(claimValidatorSupported(sampleClaim())).toBe(true);
    expect(
      claimValidatorSupported(
        sampleClaim({
          checks: { ok: false, unsupported: ["20%"], evidence_ok: true },
        }),
      ),
    ).toBe(false);
  });
});

describe("editedTextOrClaim", () => {
  test("returns undefined when unchanged", () => {
    expect(editedTextOrClaim("  same ", sampleClaim({ text: "same" }))).toBe(
      undefined,
    );
    expect(editedTextOrClaim("new text", sampleClaim())).toBe("new text");
  });
});

describe("mergeClaimAfterDecide", () => {
  test("replaces updated claim", () => {
    const a = sampleClaim({ id: "a" });
    const b = sampleClaim({ id: "b", status: "accepted" });
    const merged = mergeClaimAfterDecide([a, sampleClaim({ id: "b" })], b);
    expect(merged.find((c) => c.id === "b")?.status).toBe("accepted");
  });
});
