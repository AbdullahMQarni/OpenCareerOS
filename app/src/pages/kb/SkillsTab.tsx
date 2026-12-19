import {
  ActionIcon,
  Box,
  Button,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { kbCreate, kbDelete, kbUpdate, type Skill } from "../../api";
import { ConfirmModal } from "../../components/ConfirmModal";
import { EmptyState } from "../../components/EmptyState";
import { FormModal } from "../../components/FormModal";
import { EditIcon, PlusIcon, TrashIcon } from "../../components/icons";
import { KbDraftBadge } from "../../components/KbDraftBadge";
import {
  extractErrorMessage,
  groupSkillsByCategory,
  isTooLong,
  KB_SHORT_MAX_LENGTH,
  normalizeOptional,
} from "../../kb";
import { useKbFocusEdit } from "../../useKbFocusEdit";

const SKILL_LEVELS = [
  "beginner",
  "intermediate",
  "advanced",
  "expert",
] as const;

export interface SkillsTabProps {
  skills: Skill[];
  onReload: () => Promise<void>;
  focusFactId?: string;
  onFocusConsumed?: () => void;
}

export function SkillsTab({
  skills,
  onReload,
  focusFactId,
  onFocusConsumed,
}: SkillsTabProps) {
  const { t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Skill | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [deletingTarget, setDeletingTarget] = useState<Skill | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const form = useForm({
    initialValues: {
      name: "",
      category: "",
      level: "",
    },
    validate: {
      name: (value) => {
        if (!value.trim()) return t("kb.common.required");
        if (isTooLong(value, KB_SHORT_MAX_LENGTH)) {
          return t("kb.common.maxLength", { max: KB_SHORT_MAX_LENGTH });
        }
        return null;
      },
      category: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? t("kb.common.maxLength", { max: KB_SHORT_MAX_LENGTH })
          : null,
    },
  });

  const groups = useMemo(
    () => groupSkillsByCategory(skills, t("kb.skills.uncategorized")),
    [skills, t],
  );

  const levelOptions = SKILL_LEVELS.map((lvl) => ({
    value: lvl,
    label: t(`kb.skills.levels.${lvl}`),
  }));

  const openAdd = () => {
    setEditing(null);
    form.reset();
    setSaveError(null);
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (skill: Skill) => {
      setEditing(skill);
      form.setValues({
        name: skill.name,
        category: skill.category ?? "",
        level: skill.level ?? "",
      });
      setSaveError(null);
      setModalOpen(true);
    },
    [form],
  );

  useKbFocusEdit(skills, focusFactId, openEdit, onFocusConsumed);

  const handleSave = form.onSubmit(async (values) => {
    setSaving(true);
    setSaveError(null);
    const payload = {
      name: values.name.trim(),
      category: normalizeOptional(values.category),
      level: values.level || null,
    };

    try {
      if (editing) {
        await kbUpdate("skills", editing.id, payload);
      } else {
        await kbCreate("skills", payload);
      }
      form.reset();
      setModalOpen(false);
      await onReload();
    } catch (err) {
      setSaveError(extractErrorMessage(err, t("kb.common.saveError")));
    } finally {
      setSaving(false);
    }
  });

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await kbDelete("skills", deletingTarget.id);
      setDeletingTarget(null);
      await onReload();
    } catch (err) {
      setDeleteError(extractErrorMessage(err, t("kb.common.deleteError")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Title order={2}>{t("kb.tabs.skills")}</Title>
        <Button
          type="button"
          leftSection={<PlusIcon width={16} height={16} />}
          onClick={openAdd}
        >
          {t("kb.skills.add")}
        </Button>
      </Group>

      {skills.length === 0 ? (
        <EmptyState
          title={t("kb.skills.emptyTitle")}
          body={t("kb.skills.emptyBody")}
          actionLabel={t("kb.skills.add")}
          onAction={openAdd}
        />
      ) : (
        <Stack gap="md">
          {groups.map((group) => (
            <Box
              key={group.category}
              style={{
                backgroundColor: "var(--ocos-paper)",
                borderRadius: "var(--ocos-radius-card)",
                padding: "18px 20px",
              }}
            >
              <Stack gap="sm">
                <Title order={3} dir="auto">
                  {group.category}
                </Title>
                <Box
                  component="ul"
                  style={{
                    listStyle: "none",
                    margin: 0,
                    padding: 0,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "var(--mantine-spacing-xs)",
                  }}
                >
                  {group.items.map((skill) => (
                    <Box
                      key={skill.id}
                      component="li"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        backgroundColor: "var(--ocos-cream)",
                        borderRadius: "var(--ocos-radius-pill)",
                        paddingInlineStart: "12px",
                        paddingInlineEnd: "6px",
                        paddingBlock: "4px",
                      }}
                    >
                      <Text size="sm" fw={500} dir="auto">
                        {skill.name}
                      </Text>
                      <KbDraftBadge row={skill} />
                      {skill.level && (
                        <Text size="xs" c="var(--ocos-text-muted)">
                          ·{" "}
                          {t(`kb.skills.levels.${skill.level}`, {
                            defaultValue: skill.level,
                          })}
                        </Text>
                      )}
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        aria-label={`${t("kb.common.edit")} ${skill.name}`}
                        onClick={() => openEdit(skill)}
                        style={{ color: "var(--ocos-text-muted)" }}
                      >
                        <EditIcon width={14} height={14} />
                      </ActionIcon>
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        className="ocos-btn-destructive"
                        aria-label={`${t("kb.common.delete")} ${skill.name}`}
                        onClick={() => {
                          setDeleteError(null);
                          setDeletingTarget(skill);
                        }}
                      >
                        <TrashIcon width={14} height={14} />
                      </ActionIcon>
                    </Box>
                  ))}
                </Box>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}

      <FormModal
        opened={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSaveError(null);
        }}
        title={editing ? t("kb.skills.edit") : t("kb.skills.add")}
        error={saveError}
        size="md"
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form onSubmit={handleSave}>
          <Stack gap="md">
            <TextInput
              label={t("kb.skills.name")}
              required
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("name")}
            />
            <TextInput
              label={t("kb.skills.category")}
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("category")}
            />
            <Select
              label={t("kb.skills.level")}
              data={levelOptions}
              clearable
              {...form.getInputProps("level")}
            />
            <Group justify="flex-end" gap="sm" mt="xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                {t("kb.common.cancel")}
              </Button>
              <Button type="submit" loading={saving}>
                {t("kb.common.save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </FormModal>

      <ConfirmModal
        opened={deletingTarget !== null}
        title={t("kb.common.confirmDeleteTitle")}
        body={t("kb.common.confirmDeleteBody", {
          name: deletingTarget?.name ?? "",
        })}
        confirmLabel={t("kb.common.delete")}
        cancelLabel={t("kb.common.cancel")}
        loading={deleting}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        closeAriaLabel={t("kb.common.closeModal")}
        onClose={() => {
          setDeletingTarget(null);
          setDeleteError(null);
        }}
      />
    </Stack>
  );
}
