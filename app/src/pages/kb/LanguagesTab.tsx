import { Button, Group, Select, Stack, TextInput, Title } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  kbCreate,
  kbDelete,
  kbUpdate,
  type Language as SpokenLanguage,
} from "../../api";
import { CardActions } from "../../components/CardActions";
import { ConfirmModal } from "../../components/ConfirmModal";
import { EmptyState } from "../../components/EmptyState";
import { FormModal } from "../../components/FormModal";
import { PlusIcon } from "../../components/icons";
import { RecordCard } from "../../components/RecordCard";
import { draftRecordTag } from "../../inbox";
import { extractErrorMessage, isTooLong, KB_SHORT_MAX_LENGTH } from "../../kb";
import { useKbFocusEdit } from "../../useKbFocusEdit";

const PROFICIENCY_LEVELS = [
  "native",
  "fluent",
  "professional",
  "intermediate",
  "basic",
] as const;

export interface LanguagesTabProps {
  items: SpokenLanguage[];
  onReload: () => Promise<void>;
  focusFactId?: string;
  onFocusConsumed?: () => void;
}

export function LanguagesTab({
  items,
  onReload,
  focusFactId,
  onFocusConsumed,
}: LanguagesTabProps) {
  const { t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SpokenLanguage | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [deletingTarget, setDeletingTarget] = useState<SpokenLanguage | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const form = useForm({
    initialValues: {
      name: "",
      proficiency: "",
    },
    validate: {
      name: (value) => {
        if (!value.trim()) return t("kb.common.required");
        if (isTooLong(value, KB_SHORT_MAX_LENGTH)) {
          return t("kb.common.maxLength", { max: KB_SHORT_MAX_LENGTH });
        }
        return null;
      },
    },
  });

  const proficiencyOptions = PROFICIENCY_LEVELS.map((lvl) => ({
    value: lvl,
    label: t(`kb.languages.levels.${lvl}`),
  }));

  const openAdd = () => {
    setEditing(null);
    form.reset();
    setSaveError(null);
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (item: SpokenLanguage) => {
      setEditing(item);
      form.setValues({
        name: item.name,
        proficiency: item.proficiency ?? "",
      });
      setSaveError(null);
      setModalOpen(true);
    },
    [form],
  );

  useKbFocusEdit(items, focusFactId, openEdit, onFocusConsumed);

  const handleSave = form.onSubmit(async (values) => {
    setSaving(true);
    setSaveError(null);
    const payload = {
      name: values.name.trim(),
      proficiency: values.proficiency || null,
    };

    try {
      if (editing) {
        await kbUpdate("languages", editing.id, payload);
      } else {
        await kbCreate("languages", payload);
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
      await kbDelete("languages", deletingTarget.id);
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
        <Title order={2}>{t("kb.tabs.languages")}</Title>
        <Button
          type="button"
          leftSection={<PlusIcon width={16} height={16} />}
          onClick={openAdd}
        >
          {t("kb.languages.add")}
        </Button>
      </Group>

      {items.length === 0 ? (
        <EmptyState
          title={t("kb.languages.emptyTitle")}
          body={t("kb.languages.emptyBody")}
          actionLabel={t("kb.languages.add")}
          onAction={openAdd}
        />
      ) : (
        <div className="ocos-grid">
          {items.map((item) => {
            const levelLabel = item.proficiency
              ? t(`kb.languages.levels.${item.proficiency}`, {
                  defaultValue: item.proficiency,
                })
              : undefined;
            const draftTag = draftRecordTag(item, t("kb.common.draftBadge"));
            const tags = [
              ...(levelLabel
                ? [{ label: levelLabel, variant: "positive" as const }]
                : []),
              ...(draftTag ? [draftTag] : []),
            ];

            return (
              <RecordCard
                key={item.id}
                year="—"
                title={item.name}
                tags={tags.length > 0 ? tags : undefined}
                actions={
                  <CardActions
                    editLabel={t("kb.common.edit")}
                    deleteLabel={t("kb.common.delete")}
                    onEdit={() => openEdit(item)}
                    onDelete={() => {
                      setDeleteError(null);
                      setDeletingTarget(item);
                    }}
                  />
                }
              />
            );
          })}
        </div>
      )}

      <FormModal
        opened={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSaveError(null);
        }}
        title={editing ? t("kb.languages.edit") : t("kb.languages.add")}
        error={saveError}
        size="md"
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form onSubmit={handleSave}>
          <Stack gap="md">
            <TextInput
              label={t("kb.languages.name")}
              required
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("name")}
            />
            <Select
              label={t("kb.languages.proficiency")}
              data={proficiencyOptions}
              clearable
              {...form.getInputProps("proficiency")}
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
