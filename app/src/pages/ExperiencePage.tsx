import {
  Box,
  Button,
  Divider,
  Group,
  MultiSelect,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  type Achievement,
  kbCreate,
  kbDelete,
  kbList,
  kbUpdate,
  type Position,
  positionSkillLinks,
  type Skill,
  setPositionSkills,
} from "../api";
import { CardActions } from "../components/CardActions";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState } from "../components/EmptyState";
import { ErrorAlert } from "../components/ErrorAlert";
import { FormModal } from "../components/FormModal";
import { Hero } from "../components/Hero";
import { PlusIcon } from "../components/icons";
import { RecordCard } from "../components/RecordCard";
import { Tag } from "../components/Tag";
import { formatYearMonth, yearOf } from "../format";
import { draftBadgeVisible, draftRecordTag } from "../inbox";
import {
  extractErrorMessage,
  isDateRangeValid,
  isTooLong,
  KB_LONG_MAX_LENGTH,
  KB_SHORT_MAX_LENGTH,
  normalizeOptional,
  toMonthValue,
} from "../kb";
import { resolveLanguage } from "../language";
import { useKbFocusEdit } from "../useKbFocusEdit";
import type { PageProps } from "./KnowledgePage";

type DeleteTarget =
  | { kind: "position"; item: Position }
  | { kind: "achievement"; item: Achievement };

export function ExperiencePage({
  greetingLine,
  topSlot,
  focusFact,
  onFocusConsumed,
}: PageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [positions, setPositions] = useState<Position[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Position modal state
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPosition, setEditingPosition] = useState<Position | null>(null);
  const [posSaving, setPosSaving] = useState(false);
  const [posSaveError, setPosSaveError] = useState<string | null>(null);

  // Achievement modal state
  const [achModalOpen, setAchModalOpen] = useState(false);
  const [editingAchievement, setEditingAchievement] =
    useState<Achievement | null>(null);
  const [achSaving, setAchSaving] = useState(false);
  const [achSaveError, setAchSaveError] = useState<string | null>(null);

  // Link skills modal state
  const [linkModalPosition, setLinkModalPosition] = useState<Position | null>(
    null,
  );
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [linkingSkills, setLinkingSkills] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkedSkills, setLinkedSkills] = useState<Record<string, string[]>>(
    {},
  );

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const maxLengthMsg = (max: number) => t("kb.common.maxLength", { max });

  const positionOptions = useMemo(
    () =>
      positions.map((pos) => ({
        value: pos.id,
        label: pos.organization
          ? `${pos.title} · ${pos.organization}`
          : pos.title,
      })),
    [positions],
  );

  const positionForm = useForm({
    initialValues: {
      title: "",
      organization: "",
      location: "",
      start_date: "",
      end_date: "",
      description: "",
    },
    validate: {
      title: (value) => {
        if (!value.trim()) return t("titleRequired");
        if (isTooLong(value, KB_SHORT_MAX_LENGTH)) {
          return maxLengthMsg(KB_SHORT_MAX_LENGTH);
        }
        return null;
      },
      organization: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
          : null,
      location: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
          : null,
      description: (value) =>
        isTooLong(value, KB_LONG_MAX_LENGTH)
          ? maxLengthMsg(KB_LONG_MAX_LENGTH)
          : null,
      end_date: (value, values) =>
        isDateRangeValid(values.start_date, value) ? null : t("dateOrder"),
    },
  });

  const achievementForm = useForm({
    initialValues: {
      position_id: "",
      text: "",
      metric: "",
    },
    validate: {
      position_id: (value) => (value ? null : t("kb.common.required")),
      text: (value) => {
        if (!value.trim()) return t("kb.common.required");
        if (isTooLong(value, KB_LONG_MAX_LENGTH)) {
          return maxLengthMsg(KB_LONG_MAX_LENGTH);
        }
        return null;
      },
      metric: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
          : null,
    },
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [posRows, achRows, skillRows, links] = await Promise.all([
        kbList("positions"),
        kbList("achievements"),
        kbList("skills"),
        positionSkillLinks(),
      ]);
      setPositions(posRows);
      setAchievements(achRows);
      setSkills(skillRows);
      const linked: Record<string, string[]> = {};
      for (const l of links) {
        linked[l.position_id] = [...(linked[l.position_id] ?? []), l.skill_id];
      }
      setLinkedSkills(linked);
    } catch (err) {
      setLoadError(extractErrorMessage(err, t("loadError")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const achievementsByPosition = useMemo(() => {
    const map = new Map<string, Achievement[]>();
    for (const ach of achievements) {
      if (!ach.position_id) continue;
      const list = map.get(ach.position_id);
      if (list) {
        list.push(ach);
      } else {
        map.set(ach.position_id, [ach]);
      }
    }
    return map;
  }, [achievements]);

  const skillById = useMemo(
    () => new Map(skills.map((skill) => [skill.id, skill])),
    [skills],
  );

  const skillOptions = useMemo(
    () => skills.map((skill) => ({ value: skill.id, label: skill.name })),
    [skills],
  );

  const openAddPosition = () => {
    setEditingPosition(null);
    positionForm.reset();
    setPosSaveError(null);
    setPosModalOpen(true);
  };

  const openEditPosition = (pos: Position) => {
    setEditingPosition(pos);
    positionForm.setValues({
      title: pos.title,
      organization: pos.organization ?? "",
      location: pos.location ?? "",
      start_date: toMonthValue(pos.start_date),
      end_date: toMonthValue(pos.end_date),
      description: pos.description ?? "",
    });
    setPosSaveError(null);
    setPosModalOpen(true);
  };

  const handleSavePosition = positionForm.onSubmit(async (values) => {
    setPosSaving(true);
    setPosSaveError(null);
    const payload = {
      title: values.title.trim(),
      organization: normalizeOptional(values.organization),
      location: normalizeOptional(values.location),
      start_date: values.start_date || null,
      end_date: values.end_date || null,
      description: normalizeOptional(values.description),
      lang: language,
    };

    try {
      if (editingPosition) {
        await kbUpdate("positions", editingPosition.id, payload);
      } else {
        await kbCreate("positions", payload);
      }
      positionForm.reset();
      setPosModalOpen(false);
      await load();
    } catch (err) {
      setPosSaveError(extractErrorMessage(err, t("saveError")));
    } finally {
      setPosSaving(false);
    }
  });

  const openAddAchievement = (positionId: string) => {
    setEditingAchievement(null);
    achievementForm.setValues({
      position_id: positionId,
      text: "",
      metric: "",
    });
    setAchSaveError(null);
    setAchModalOpen(true);
  };

  const openEditAchievement = (ach: Achievement) => {
    setEditingAchievement(ach);
    achievementForm.setValues({
      position_id: ach.position_id ?? "",
      text: ach.text,
      metric: ach.metric ?? "",
    });
    setAchSaveError(null);
    setAchModalOpen(true);
  };

  const focusPositionId =
    focusFact?.kind === "position" ? focusFact.id : undefined;
  const focusAchievementId =
    focusFact?.kind === "achievement" ? focusFact.id : undefined;

  useKbFocusEdit(positions, focusPositionId, openEditPosition, onFocusConsumed);
  useKbFocusEdit(
    achievements,
    focusAchievementId,
    openEditAchievement,
    onFocusConsumed,
  );

  const handleSaveAchievement = achievementForm.onSubmit(async (values) => {
    setAchSaving(true);
    setAchSaveError(null);
    const payload = {
      text: values.text.trim(),
      metric: normalizeOptional(values.metric),
      position_id: values.position_id,
      project_id: editingAchievement?.project_id ?? null,
    };

    try {
      if (editingAchievement) {
        await kbUpdate("achievements", editingAchievement.id, payload);
      } else {
        await kbCreate("achievements", payload);
      }
      achievementForm.reset();
      setAchModalOpen(false);
      await load();
    } catch (err) {
      setAchSaveError(extractErrorMessage(err, t("kb.common.saveError")));
    } finally {
      setAchSaving(false);
    }
  });

  const openLinkSkills = (pos: Position) => {
    setLinkModalPosition(pos);
    setSelectedSkillIds(linkedSkills[pos.id] ?? []);
    setLinkError(null);
  };

  const handleLinkSkills = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!linkModalPosition) return;
    setLinkingSkills(true);
    setLinkError(null);
    try {
      await setPositionSkills(linkModalPosition.id, selectedSkillIds);
      setLinkedSkills((prev) => ({
        ...prev,
        [linkModalPosition.id]: [...selectedSkillIds],
      }));
      setLinkModalPosition(null);
    } catch (err) {
      setLinkError(extractErrorMessage(err, t("kb.common.saveError")));
    } finally {
      setLinkingSkills(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === "position") {
        await kbDelete("positions", deleteTarget.item.id);
      } else {
        await kbDelete("achievements", deleteTarget.item.id);
      }
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setDeleteError(extractErrorMessage(err, t("deleteError")));
    } finally {
      setDeleting(false);
    }
  };

  const renderPositionCard = (position: Position) => {
    const startFormatted = formatYearMonth(position.start_date, language);
    const endFormatted = position.end_date
      ? formatYearMonth(position.end_date, language)
      : position.start_date
        ? t("present")
        : "";
    const dateRange =
      startFormatted && endFormatted
        ? `${startFormatted} – ${endFormatted}`
        : startFormatted || endFormatted;

    const metaParts = [
      position.organization,
      position.location,
      dateRange,
    ].filter(Boolean);

    const tags = [
      ...(position.start_date && !position.end_date
        ? [{ label: t("present"), variant: "positive" as const }]
        : []),
      ...(draftBadgeVisible(position)
        ? [{ label: t("kb.common.draftBadge"), variant: "neutral" as const }]
        : []),
    ];
    const positionTags = tags.length > 0 ? tags : undefined;

    const posAchievements = achievementsByPosition.get(position.id) ?? [];
    const linkedIds = linkedSkills[position.id] ?? [];

    return (
      <RecordCard
        key={position.id}
        year={yearOf(position.start_date, language)}
        title={position.title}
        meta={metaParts.join(" · ") || undefined}
        description={position.description || undefined}
        tags={positionTags}
        actions={
          <CardActions
            editLabel={t("edit")}
            deleteLabel={t("delete")}
            onEdit={() => openEditPosition(position)}
            onDelete={() => {
              setDeleteError(null);
              setDeleteTarget({ kind: "position", item: position });
            }}
          />
        }
      >
        <Divider color="var(--ocos-sand)" my="xs" />

        <Stack gap="xs">
          <Group justify="space-between" align="center" wrap="wrap" gap="xs">
            <Text size="sm" fw={600} c="var(--ocos-text-muted)">
              {t("kb.experience.achievements")}
            </Text>
            <Group gap="xs" wrap="wrap">
              {skills.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => openLinkSkills(position)}
                  style={{ minHeight: "36px" }}
                >
                  {t("kb.experience.linkedSkills")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="xs"
                leftSection={<PlusIcon width={14} height={14} />}
                onClick={() => openAddAchievement(position.id)}
                style={{ minHeight: "36px" }}
              >
                {t("kb.experience.addAchievement")}
              </Button>
            </Group>
          </Group>

          {posAchievements.length === 0 ? (
            <Text size="xs" c="var(--ocos-text-muted)">
              {t("kb.experience.noAchievements")}
            </Text>
          ) : (
            <Stack gap={6}>
              {posAchievements.map((ach) => (
                <Box
                  key={ach.id}
                  style={{
                    backgroundColor: "var(--ocos-cream)",
                    borderRadius: "var(--ocos-radius-input)",
                    padding: "8px 12px",
                  }}
                >
                  <Group
                    justify="space-between"
                    align="flex-start"
                    gap="xs"
                    wrap="nowrap"
                  >
                    <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
                      <Group gap={6} wrap="wrap">
                        <Text size="sm" dir="auto" style={{ lineHeight: 1.5 }}>
                          {ach.text}
                        </Text>
                        {draftRecordTag(ach, t("kb.common.draftBadge")) ? (
                          <Tag>{t("kb.common.draftBadge")}</Tag>
                        ) : null}
                      </Group>
                      {ach.metric && (
                        <Text
                          size="xs"
                          dir="auto"
                          c="var(--ocos-saffron-ink)"
                          fw={600}
                        >
                          {ach.metric}
                        </Text>
                      )}
                    </Stack>
                    <CardActions
                      size="sm"
                      editLabel={t("kb.common.edit")}
                      deleteLabel={t("kb.common.delete")}
                      onEdit={() => openEditAchievement(ach)}
                      onDelete={() => {
                        setDeleteError(null);
                        setDeleteTarget({ kind: "achievement", item: ach });
                      }}
                    />
                  </Group>
                </Box>
              ))}
            </Stack>
          )}

          {linkedIds.length > 0 && (
            <Group gap={6} wrap="wrap" mt={4}>
              {linkedIds.map((id) => {
                const skill = skillById.get(id);
                return skill ? (
                  <Tag key={id} variant="neutral">
                    <span dir="auto">{skill.name}</span>
                  </Tag>
                ) : null;
              })}
            </Group>
          )}
        </Stack>
      </RecordCard>
    );
  };

  return (
    <Stack gap="xl">
      <Hero
        greetingLine={greetingLine}
        headline={t("positions")}
        actionLabel={t("addPosition")}
        onAction={openAddPosition}
        topSlot={topSlot}
      />

      <Stack gap="md" aria-live="polite">
        {loadError && (
          <ErrorAlert
            message={loadError}
            retryLabel={t("retry")}
            onRetry={() => void load()}
          />
        )}

        {loading ? (
          <Text c="var(--ocos-text-muted)">{t("loading")}</Text>
        ) : !loadError && positions.length === 0 ? (
          <EmptyState
            title={t("emptyTitle")}
            body={t("empty")}
            actionLabel={t("addPosition")}
            onAction={openAddPosition}
          />
        ) : (
          <div className="ocos-grid">{positions.map(renderPositionCard)}</div>
        )}
      </Stack>

      <FormModal
        opened={posModalOpen}
        onClose={() => {
          setPosModalOpen(false);
          setPosSaveError(null);
        }}
        title={editingPosition ? t("editPosition") : t("newPosition")}
        error={posSaveError}
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form onSubmit={handleSavePosition}>
          <Stack gap="md">
            <TextInput
              label={t("title")}
              required
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...positionForm.getInputProps("title")}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label={t("organization")}
                dir="auto"
                maxLength={KB_SHORT_MAX_LENGTH}
                {...positionForm.getInputProps("organization")}
              />
              <TextInput
                label={t("location")}
                dir="auto"
                maxLength={KB_SHORT_MAX_LENGTH}
                {...positionForm.getInputProps("location")}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                type="month"
                label={t("startDate")}
                {...positionForm.getInputProps("start_date")}
              />
              <TextInput
                type="month"
                label={t("endDate")}
                {...positionForm.getInputProps("end_date")}
              />
            </SimpleGrid>
            <Textarea
              label={t("description")}
              dir="auto"
              autosize
              minRows={3}
              maxLength={KB_LONG_MAX_LENGTH}
              {...positionForm.getInputProps("description")}
            />
            <Group justify="flex-end" gap="sm" mt="xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPosModalOpen(false)}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" loading={posSaving}>
                {t("save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </FormModal>

      <FormModal
        opened={achModalOpen}
        onClose={() => {
          setAchModalOpen(false);
          setAchSaveError(null);
        }}
        title={
          editingAchievement
            ? t("kb.experience.editAchievement")
            : t("kb.experience.addAchievement")
        }
        error={achSaveError}
        size="md"
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form onSubmit={handleSaveAchievement}>
          <Stack gap="md">
            <Select
              label={t("kb.experience.achievementPosition")}
              data={positionOptions}
              required
              searchable
              {...achievementForm.getInputProps("position_id")}
            />
            <Textarea
              label={t("kb.experience.achievementText")}
              required
              dir="auto"
              autosize
              minRows={2}
              maxLength={KB_LONG_MAX_LENGTH}
              {...achievementForm.getInputProps("text")}
            />
            <TextInput
              label={t("kb.experience.achievementMetric")}
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...achievementForm.getInputProps("metric")}
            />
            <Group justify="flex-end" gap="sm" mt="xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAchModalOpen(false)}
              >
                {t("kb.common.cancel")}
              </Button>
              <Button type="submit" loading={achSaving}>
                {t("kb.common.save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </FormModal>

      <FormModal
        opened={linkModalPosition !== null}
        onClose={() => {
          setLinkModalPosition(null);
          setLinkError(null);
        }}
        title={t("kb.experience.linkedSkills")}
        error={linkError}
        size="md"
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form
          onSubmit={(event) => {
            void handleLinkSkills(event);
          }}
        >
          <Stack gap="md">
            <MultiSelect
              label={linkModalPosition?.title}
              placeholder={t("kb.experience.linkSkillsPlaceholder")}
              data={skillOptions}
              value={selectedSkillIds}
              onChange={setSelectedSkillIds}
              searchable
            />
            <Group justify="flex-end" gap="sm">
              <Button
                type="button"
                variant="outline"
                onClick={() => setLinkModalPosition(null)}
              >
                {t("kb.common.cancel")}
              </Button>
              <Button type="submit" loading={linkingSkills}>
                {t("kb.experience.linkSkillsSave")}
              </Button>
            </Group>
          </Stack>
        </form>
      </FormModal>

      <ConfirmModal
        opened={deleteTarget !== null}
        title={t("confirmDeleteTitle")}
        body={t("confirmDeleteBody", {
          name:
            deleteTarget?.kind === "position"
              ? deleteTarget.item.title
              : (deleteTarget?.item.text ?? ""),
        })}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        error={deleteError}
        onConfirm={() => void handleConfirmDelete()}
        closeAriaLabel={t("kb.common.closeModal")}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
      />
    </Stack>
  );
}
