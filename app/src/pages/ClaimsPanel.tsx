import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invokeErrorMessage } from "../aiCard";
import { type CvClaim, cvClaimDecide, cvClaimsList } from "../api";
import {
  claimsNeedReview,
  claimValidatorSupported,
  editedTextOrClaim,
  mergeClaimAfterDecide,
} from "../claims";
export interface ClaimsPanelProps {
  cvId: string;
  onPreviewRefresh: () => void;
  onOpenFact: (kind: string, id: string) => void;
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

export function ClaimsPanel({
  cvId,
  onPreviewRefresh,
  onOpenFact,
}: ClaimsPanelProps) {
  const { t } = useTranslation();

  const [claims, setClaims] = useState<CvClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editClaim, setEditClaim] = useState<CvClaim | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await cvClaimsList(cvId);
      setClaims(rows);
    } catch (err) {
      setLoadError(invokeErrorMessage(err));
      setClaims([]);
    } finally {
      setLoading(false);
    }
  }, [cvId]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (
    claim: CvClaim,
    accept: boolean,
    editedText?: string,
  ) => {
    setBusyId(claim.id);
    setStatusMessage(null);
    try {
      const updated = await cvClaimDecide(claim.id, accept, editedText);
      setClaims((prev) => mergeClaimAfterDecide(prev, updated));
      setStatusMessage(
        accept
          ? t("cvPage.claims.acceptedAnnouncement")
          : t("cvPage.claims.rejectedAnnouncement"),
      );
      onPreviewRefresh();
    } catch (err) {
      setStatusMessage(invokeErrorMessage(err));
    } finally {
      setBusyId(null);
      setEditClaim(null);
    }
  };

  if (loading && claims.length === 0) {
    return (
      <Text size="sm" c="var(--ocos-text-muted)">
        {t("cvPage.claims.loading")}
      </Text>
    );
  }

  if (!claimsNeedReview(claims) && !loadError) {
    return null;
  }

  return (
    <Paper
      withBorder
      radius="lg"
      p="lg"
      style={{ backgroundColor: "var(--ocos-paper)" }}
    >
      <Box
        role="status"
        aria-live="polite"
        aria-atomic
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clip: "rect(0,0,0,0)",
        }}
      >
        {statusMessage}
      </Box>

      <Title order={2} style={{ fontSize: "20px" }} mb="md">
        {t("cvPage.claims.title")}
      </Title>

      {loadError && (
        <Alert color="red" variant="light" mb="md" role="alert">
          {loadError}
        </Alert>
      )}

      <Stack gap="md">
        {claims
          .filter((c) => c.status === "pending")
          .map((claim) => {
            const supported = claimValidatorSupported(claim);
            return (
              <Paper key={claim.id} withBorder radius="md" p="md">
                <Stack gap="sm">
                  <Group justify="space-between" wrap="wrap">
                    <Text size="sm" fw={600} dir="auto">
                      {claim.item_title}
                    </Text>
                    <Badge variant="light" color="yellow">
                      {t("cvPage.claims.pending")}
                    </Badge>
                  </Group>
                  <Text size="sm" dir="auto" style={{ whiteSpace: "pre-wrap" }}>
                    {claim.text}
                  </Text>
                  {claim.evidence.length > 0 ? (
                    <Group gap="xs">
                      <Text size="xs" fw={600}>
                        {t("cvPage.claims.evidence")}
                      </Text>
                      {claim.evidence.map((ev) => (
                        <Button
                          key={`${ev.kind}:${ev.id}`}
                          type="button"
                          size="compact-xs"
                          variant="outline"
                          aria-label={t("cvPage.claims.openFact", {
                            title: ev.title,
                          })}
                          onClick={() => onOpenFact(ev.kind, ev.id)}
                        >
                          {ev.title}
                        </Button>
                      ))}
                    </Group>
                  ) : null}
                  {supported ? (
                    <Text size="xs" c="var(--ocos-sage-tint-text)">
                      {t("cvPage.claims.supported")}
                    </Text>
                  ) : (
                    <Stack gap={4}>
                      <Text size="xs" c="var(--ocos-coral-tint-text)">
                        {t("cvPage.claims.unsupportedIntro")}
                      </Text>
                      {claim.checks.unsupported.length > 0 ? (
                        <Group gap="xs">
                          {claim.checks.unsupported.map((word) => (
                            <Badge key={word} color="red" variant="light">
                              {word}
                            </Badge>
                          ))}
                        </Group>
                      ) : null}
                      {!claim.checks.evidence_ok ? (
                        <Text size="xs" c="var(--ocos-coral-tint-text)">
                          {t("cvPage.claims.evidenceMissing")}
                        </Text>
                      ) : null}
                    </Stack>
                  )}
                  <Group gap="sm">
                    <Button
                      type="button"
                      size="xs"
                      loading={busyId === claim.id}
                      onClick={() => void decide(claim, true)}
                    >
                      {t("cvPage.claims.accept")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="default"
                      disabled={busyId !== null}
                      onClick={() => {
                        setEditClaim(claim);
                        setEditDraft(claim.text);
                      }}
                    >
                      {t("cvPage.claims.editAccept")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="light"
                      color="gray"
                      loading={busyId === claim.id}
                      onClick={() => void decide(claim, false)}
                    >
                      {t("cvPage.claims.reject")}
                    </Button>
                  </Group>
                </Stack>
              </Paper>
            );
          })}
      </Stack>

      <Modal
        opened={editClaim !== null}
        onClose={() => setEditClaim(null)}
        title={t("cvPage.claims.editTitle")}
        size="lg"
        radius="lg"
        styles={modalSurface}
      >
        {editClaim ? (
          <Stack gap="md">
            <Textarea
              label={t("cvPage.claims.editLabel")}
              value={editDraft}
              onChange={(e) => setEditDraft(e.currentTarget.value)}
              autosize
              minRows={4}
              dir="auto"
            />
            <Group justify="flex-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditClaim(null)}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                loading={busyId === editClaim.id}
                onClick={() =>
                  void decide(
                    editClaim,
                    true,
                    editedTextOrClaim(editDraft, editClaim),
                  )
                }
              >
                {t("cvPage.claims.saveAccept")}
              </Button>
            </Group>
          </Stack>
        ) : null}
      </Modal>
    </Paper>
  );
}
