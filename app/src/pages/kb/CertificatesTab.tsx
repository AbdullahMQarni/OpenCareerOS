import {
  Button,
  Group,
  SimpleGrid,
  Stack,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Certificate, kbCreate, kbDelete, kbUpdate } from "../../api";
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
  isValidOptionalHttpUrl,
  KB_SHORT_MAX_LENGTH,
  normalizeOptional,
  toMonthValue,
} from "../../kb";
import type { Language } from "../../language";
import { useKbFocusEdit } from "../../useKbFocusEdit";

export interface CertificatesTabProps {
  language: Language;
  items: Certificate[];
  onReload: () => Promise<void>;
  focusFactId?: string;
  onFocusConsumed?: () => void;
}

export function CertificatesTab({
  language,
  items,
  onReload,
  focusFactId,
  onFocusConsumed,
}: CertificatesTabProps) {
  const { t } = useTranslation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Certificate | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [deletingTarget, setDeletingTarget] = useState<Certificate | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const maxLengthMsg = (max: number) => t("kb.common.maxLength", { max });

  const form = useForm({
    initialValues: {
      name: "",
      issuer: "",
      issued_on: "",
      expires_on: "",
      credential_url: "",
    },
    validate: {
      name: (value) => {
        if (!value.trim()) return t("kb.common.required");
        if (isTooLong(value, KB_SHORT_MAX_LENGTH)) {
          return maxLengthMsg(KB_SHORT_MAX_LENGTH);
        }
        return null;
      },
      issuer: (value) =>
        isTooLong(value, KB_SHORT_MAX_LENGTH)
          ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
          : null,
      credential_url: (value) =>
        isValidOptionalHttpUrl(value)
          ? isTooLong(value, KB_SHORT_MAX_LENGTH)
            ? maxLengthMsg(KB_SHORT_MAX_LENGTH)
            : null
          : t("kb.common.invalidUrl"),
      expires_on: (value, values) =>
        isDateRangeValid(values.issued_on, value)
          ? null
          : t("kb.certificates.expiryOrder"),
    },
  });

  const openAdd = () => {
    setEditing(null);
    form.reset();
    setSaveError(null);
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (item: Certificate) => {
      setEditing(item);
      form.setValues({
        name: item.name,
        issuer: item.issuer ?? "",
        issued_on: toMonthValue(item.issued_on),
        expires_on: toMonthValue(item.expires_on),
        credential_url: item.credential_url ?? "",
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
      issuer: normalizeOptional(values.issuer),
      issued_on: values.issued_on || null,
      expires_on: values.expires_on || null,
      credential_url: normalizeOptional(values.credential_url),
    };

    try {
      if (editing) {
        await kbUpdate("certificates", editing.id, payload);
      } else {
        await kbCreate("certificates", payload);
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
      await kbDelete("certificates", deletingTarget.id);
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
        <Title order={2}>{t("kb.tabs.certificates")}</Title>
        <Button
          type="button"
          leftSection={<PlusIcon width={16} height={16} />}
          onClick={openAdd}
        >
          {t("kb.certificates.add")}
        </Button>
      </Group>

      {items.length === 0 ? (
        <EmptyState
          title={t("kb.certificates.emptyTitle")}
          body={t("kb.certificates.emptyBody")}
          actionLabel={t("kb.certificates.add")}
          onAction={openAdd}
        />
      ) : (
        <div className="ocos-grid">
          {items.map((item) => {
            const issuedFormatted = formatYearMonth(item.issued_on, language);
            const expiresFormatted = formatYearMonth(item.expires_on, language);
            const dateRange =
              issuedFormatted && expiresFormatted
                ? `${issuedFormatted} – ${expiresFormatted}`
                : issuedFormatted || expiresFormatted;
            const meta = [item.issuer, dateRange, item.credential_url]
              .filter(Boolean)
              .join(" · ");
            const draftTag = draftRecordTag(item, t("kb.common.draftBadge"));

            return (
              <RecordCard
                key={item.id}
                year={yearOf(item.issued_on, language)}
                title={item.name}
                meta={meta || undefined}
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
        title={editing ? t("kb.certificates.edit") : t("kb.certificates.add")}
        error={saveError}
        closeAriaLabel={t("kb.common.closeModal")}
      >
        <form onSubmit={handleSave}>
          <Stack gap="md">
            <TextInput
              label={t("kb.certificates.name")}
              required
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("name")}
            />
            <TextInput
              label={t("kb.certificates.issuer")}
              dir="auto"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("issuer")}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                type="month"
                label={t("kb.certificates.issuedOn")}
                {...form.getInputProps("issued_on")}
              />
              <TextInput
                type="month"
                label={t("kb.certificates.expiresOn")}
                {...form.getInputProps("expires_on")}
              />
            </SimpleGrid>
            <TextInput
              label={t("kb.certificates.credentialUrl")}
              dir="ltr"
              maxLength={KB_SHORT_MAX_LENGTH}
              {...form.getInputProps("credential_url")}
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
