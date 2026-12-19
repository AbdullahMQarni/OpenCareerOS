import {
  Button,
  Group,
  SimpleGrid,
  Stack,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Education, kbCreate, kbDelete, kbUpdate } from "../../api";
import { CardActions } from "../../components/CardActions";
import { ConfirmModal } from "../../components/ConfirmModal";
import { EmptyState } from "../../components/EmptyState";
import { FormModal } from "../../components/FormModal";
import { PlusIcon } from "../../components/icons";
import { RecordCard } from "../../components/RecordCard";
import { formatYearMonth, yearOf } from "../../format";
import { draftRecordTag } from "../../inbox";
import {
  extractErrorMessage,
  isDateRangeValid,
  isTooLong,
  KB_LONG_MAX_LENGTH,
  KB_SHORT_MAX_LENGTH,
  normalizeOptional,
  toMonthValue,
} from "../../kb";
import type { Language } from "../../language";
import { useKbFocusEdit } from "../../useKbFocusEdit";

export interface EducationTabProps {
  language: Language;
  items: Education[];
  onReload: () => Promise<void>;
  focusFactId?: string;
  onFocusConsumed?: () => void;
}

export function EducationTab({
  language,
  items,
  onReload,
  focusFactId,
  onFocusConsumed,
}: EducationTabProps) {
  const { t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Education | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [deletingTarget, setDeletingTarget] = useState<Education | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const maxLengthMsg = (max: number) => t("kb.common.maxLength", { max });

  const form = useForm({
    initialValues: {
      institution: "",
      degree: "",
      field: "",
      start_date: "",
      end_date: "",
      description: "",
    },
    validate: {
      institution: (value) => {
        if (!value.trim()) return t("kb.common.required");
        if (isTooLong(value, KB_SHORT_MAX_LENGTH)) {
          return maxLengthMsg(KB_SHORT_MAX_LENGTH);
        }
        return null;
      },
      degree: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
          : null,
      field: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
          : null,
      description: (value) =>
        isTooLong(value, KB_LONG_MAX_LENGTH)
          ? maxLengthMsg(KB_LONG_MAX_LENGTH)
          : null,
      end_date: (value, values) =>
        isDateRangeValid(values.start_date, value)
          ? null
          : t("kb.common.dateOrder"),
    },
  });

  const openAdd = () => {
    setEditing(null);
    form.reset();
    setSaveError(null);
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (item: Education) => {
      setEditing(item);
      form.setValues({
        institution: item.institution,
        degree: item.degree ?? "",
        field: item.field ?? "",
        start_date: toMonthValue(item.start_date),
        end_date: toMonthValue(item.end_date),
        description: item.description ?? "",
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
      institution: values.institution.trim(),
      degree: normalizeOptional(values.degree),
      field: normalizeOptional(values.field),
      start_date: values.start_date || null,
      end_date: values.end_date || null,
      description: normalizeOptional(values.description),
      lang: language,
    };

    try {
      if (editing) {
        await kbUpdate("education", editing.id, payload);
      } else {
        await kbCreate("education", payload);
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
      await kbDelete("education", deletingTarget.id);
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
        <Title order={2}>{t("kb.tabs.education")}</Title>
        <Button
          type="button"
          leftSection={<PlusIcon width={16} height={16} />}
          onClick={openAdd}
        >
          {t("kb.education.add")}
        </Button>
      </Group>

      {items.length === 0 ? (
        <EmptyState
          title={t("kb.education.emptyTitle")}
          body={t("kb.education.emptyBody")}
          actionLabel={t("kb.education.add")}
          onAction={openAdd}
        />
      ) : (
        <div className="ocos-grid">
          {items.map((item) => {
            const startFormatted = formatYearMonth(item.start_date, language);
            const endFormatted = item.end_date
              ? formatYearMonth(item.end_date, language)
              : item.start_date
                ? t("kb.common.present")
                : "";
            const dateRange =
              startFormatted && endFormatted
                ? `${startFormatted} – ${endFormatted}`
                : startFormatted || endFormatted;
            const meta = [item.degree, item.field, dateRange]
              .filter(Boolean)
              .join(" · ");
            const draftTag = draftRecordTag(item, t("kb.common.draftBadge"));

            return (
              <RecordCard
                key={item.id}
                year={yearOf(item.start_date, language)}
                title={item.institution}
                meta={meta || undefined}
                description={item.description || undefined}
                tags={draftTag ? [draftTag] : undefined}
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
        title={editing ? t("kb.education.edit") : t("kb.education.add")}
        error={saveError}
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form onSubmit={handleSave}>
          <Stack gap="md">
            <TextInput
              label={t("kb.education.institution")}
              required
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("institution")}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label={t("kb.education.degree")}
                dir="auto"
                maxLength={KB_SHORT_MAX_LENGTH}
                {...form.getInputProps("degree")}
              />
              <TextInput
                label={t("kb.education.field")}
                dir="auto"
                maxLength={KB_SHORT_MAX_LENGTH}
                {...form.getInputProps("field")}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                type="month"
                label={t("kb.common.startDate")}
                {...form.getInputProps("start_date")}
              />
              <TextInput
                type="month"
                label={t("kb.common.endDate")}
                {...form.getInputProps("end_date")}
              />
            </SimpleGrid>
            <Textarea
              label={t("kb.common.description")}
              dir="auto"
              autosize
              minRows={3}
              maxLength={KB_LONG_MAX_LENGTH}
              {...form.getInputProps("description")}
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
          name: deletingTarget?.institution ?? "",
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
