import type { CvClaim, CvClaimStatus } from "./api";

export function claimsNeedReview(claims: CvClaim[]): boolean {
  return claims.some((c) => c.status === "pending");
}

export function pendingClaims(claims: CvClaim[]): CvClaim[] {
  return claims.filter((c) => c.status === "pending");
}

export function claimValidatorSupported(claim: CvClaim): boolean {
  return claim.checks.ok && claim.checks.evidence_ok;
}

export function claimStatusLabelKey(status: CvClaimStatus): string {
  switch (status) {
    case "pending":
      return "cvPage.claims.statusPending";
    case "accepted":
      return "cvPage.claims.statusAccepted";
    case "rejected":
      return "cvPage.claims.statusRejected";
  }
}

export function mergeClaimAfterDecide(
  claims: CvClaim[],
  updated: CvClaim,
): CvClaim[] {
  return claims.map((c) => (c.id === updated.id ? updated : c));
}

export function editedTextOrClaim(
  draft: string,
  claim: CvClaim,
): string | undefined {
  const trimmed = draft.trim();
  if (!trimmed || trimmed === claim.text.trim()) return undefined;
  return trimmed;
}
