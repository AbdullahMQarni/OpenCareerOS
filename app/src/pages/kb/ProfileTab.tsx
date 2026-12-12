import {
  Alert,
  Box,
  Button,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Contact,
  kbCreate,
  kbDelete,
  kbUpdate,
  type Profile,
  upsertProfile,
} from "../../api";
import { CardActions } from "../../components/CardActions";
import { ConfirmModal } from "../../components/ConfirmModal";
import { EmptyState } from "../../components/EmptyState";
import { ErrorAlert } from "../../components/ErrorAlert";
import { FormModal } from "../../components/FormModal";
import { PlusIcon } from "../../components/icons";
import { Tag } from "../../components/Tag";
import { extractErrorMessage, normalizeOptional } from "../../kb";
import type { Language } from "../../language";

const CONTACT_KINDS = [
  "email",
  "phone",
  "linkedin",
  "website",
  "github",
  "other",
] as const;

export interface ProfileTabProps {
  language: Language;
  profile: Profile | null;
  contacts: Contact[];
  onReload: () => Promise<void>;
}

export function ProfileTab({
  language,
  profile,
  contacts,
  onReload,
}: ProfileTabProps) {
  const { t } = useTranslation();

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [contactSaveError, setContactSaveError] = useState<string | null>(null);

  const [deletingContact, setDeletingContact] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const profileForm = useForm({
    initialValues: {
      full_name: profile?.full_name ?? "",
      headline: profile?.headline ?? "",
      summary: profile?.summary ?? "",
      location: profile?.location ?? "",
    },
  });

  const { setValues: setProfileValues } = profileForm;

  useEffect(() => {
    setProfileValues({
      full_name: profile?.full_name ?? "",
      headline: profile?.headline ?? "",
      summary: profile?.summary ?? "",
      location: profile?.location ?? "",
    });
  }, [profile, setProfileValues]);

  const contactForm = useForm({
    initialValues: {
      kind: "email",
      value: "",
      label: "",
    },
    validate: {
      kind: (value) => (value ? null : t("kb.common.required")),
      value: (value) => (value.trim() ? null : t("kb.common.required")),
    },
  });

  const handleSaveProfile = profileForm.onSubmit(async (values) => {
    setSavingProfile(true);
    setProfileError(null);
    setProfileSaved(false);
    try {
      await upsertProfile({
        full_name: normalizeOptional(values.full_name),
        headline: normalizeOptional(values.headline),
        summary: normalizeOptional(values.summary),
        location: normalizeOptional(values.location),
        lang: language,
      });
      setProfileSaved(true);
      await onReload();
    } catch (err) {
      setProfileError(extractErrorMessage(err, t("kb.common.saveError")));
    } finally {
      setSavingProfile(false);
    }
  });

  const openAddContact = () => {
    setEditingContact(null);
    contactForm.reset();
    contactForm.setFieldValue("kind", "email");
    setContactSaveError(null);
    setContactModalOpen(true);
  };

  const openEditContact = (contact: Contact) => {
    setEditingContact(contact);
    contactForm.setValues({
      kind: contact.kind || "other",
      value: contact.value,
      label: contact.label ?? "",
    });
    setContactSaveError(null);
    setContactModalOpen(true);
  };

  const handleSaveContact = contactForm.onSubmit(async (values) => {
    setSavingContact(true);
    setContactSaveError(null);
    const payload = {
      kind: values.kind,
      value: values.value.trim(),
      label: normalizeOptional(values.label),
    };

    try {
      if (editingContact) {
        await kbUpdate("contacts", editingContact.id, payload);
      } else {
        await kbCreate("contacts", payload);
      }
      contactForm.reset();
      setContactModalOpen(false);
      await onReload();
    } catch (err) {
      setContactSaveError(extractErrorMessage(err, t("kb.common.saveError")));
    } finally {
      setSavingContact(false);
    }
  });

  const handleDeleteContact = async () => {
    if (!deletingContact) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await kbDelete("contacts", deletingContact.id);
      setDeletingContact(null);
      await onReload();
    } catch (err) {
      setDeleteError(extractErrorMessage(err, t("kb.common.deleteError")));
    } finally {
      setDeleting(false);
    }
  };

  const kindOptions = CONTACT_KINDS.map((kind) => ({
    value: kind,
    label: t(`kb.profile.kinds.${kind}`),
  }));

  return (
    <Stack gap="xl">
      <Paper p="lg" radius="lg">
        <form onSubmit={handleSaveProfile}>
          <Stack gap="md">
            <Title order={2}>{t("kb.profile.title")}</Title>
            {profileError && <ErrorAlert message={profileError} />}
            {profileSaved && (
              <Alert
                radius="md"
                style={{
                  backgroundColor: "var(--ocos-sage-tint)",
                  color: "var(--ocos-sage-tint-text)",
                }}
              >
                {t("kb.profile.saved")}
              </Alert>
            )}
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label={t("kb.profile.fullName")}
                dir="auto"
                {...profileForm.getInputProps("full_name")}
              />
              <TextInput
                label={t("kb.profile.location")}
                dir="auto"
                {...profileForm.getInputProps("location")}
              />
            </SimpleGrid>
            <TextInput
              label={t("kb.profile.headline")}
              dir="auto"
              {...profileForm.getInputProps("headline")}
            />
            <Textarea
              label={t("kb.profile.summary")}
              dir="auto"
              autosize
              minRows={3}
              {...profileForm.getInputProps("summary")}
            />
            <Group justify="flex-end">
              <Button type="submit" loading={savingProfile}>
                {t("kb.profile.saveProfile")}
              </Button>
            </Group>
          </Stack>
        </form>
      </Paper>

      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Title order={2}>{t("kb.profile.contactsTitle")}</Title>
          <Button
            type="button"
            variant="outline"
            leftSection={<PlusIcon width={16} height={16} />}
            onClick={openAddContact}
          >
            {t("kb.profile.addContact")}
          </Button>
        </Group>

        {contacts.length === 0 ? (
          <EmptyState
            title={t("kb.profile.emptyContactsTitle")}
            body={t("kb.profile.emptyContactsBody")}
            actionLabel={t("kb.profile.addContact")}
            onAction={openAddContact}
          />
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            {contacts.map((contact) => (
              <Box
                key={contact.id}
                style={{
                  backgroundColor: "var(--ocos-paper)",
                  borderRadius: "var(--ocos-radius-card)",
                  padding: "16px 18px",
                }}
              >
                <Group
                  justify="space-between"
                  align="flex-start"
                  gap="sm"
                  wrap="nowrap"
                >
                  <Stack gap={6} style={{ minWidth: 0, flex: 1 }}>
                    <Group gap={6} wrap="wrap">
                      <Tag variant="neutral">
                        {t(`kb.profile.kinds.${contact.kind}`, {
                          defaultValue: contact.kind,
                        })}
                      </Tag>
                      {contact.label && (
                        <Text size="xs" c="var(--ocos-text-muted)" dir="auto">
                          {contact.label}
                        </Text>
                      )}
                    </Group>
                    <Text
                      size="sm"
                      fw={600}
                      dir="auto"
                      style={{ overflowWrap: "anywhere" }}
                    >
                      {contact.value}
                    </Text>
                  </Stack>
                  <CardActions
                    size="sm"
                    editLabel={t("kb.common.edit")}
                    deleteLabel={t("kb.common.delete")}
                    onEdit={() => openEditContact(contact)}
                    onDelete={() => {
                      setDeleteError(null);
                      setDeletingContact(contact);
                    }}
                  />
                </Group>
              </Box>
            ))}
          </SimpleGrid>
        )}
      </Stack>

      <FormModal
        opened={contactModalOpen}
        onClose={() => {
          setContactModalOpen(false);
          setContactSaveError(null);
        }}
        title={
          editingContact
            ? t("kb.profile.editContact")
            : t("kb.profile.addContact")
        }
        error={contactSaveError}
        size="md"
      >
        <form onSubmit={handleSaveContact}>
          <Stack gap="md">
            <Select
              label={t("kb.profile.contactKind")}
              data={kindOptions}
              required
              {...contactForm.getInputProps("kind")}
            />
            <TextInput
              label={t("kb.profile.contactValue")}
              required
              dir="auto"
              {...contactForm.getInputProps("value")}
            />
            <TextInput
              label={t("kb.profile.contactLabel")}
              dir="auto"
              {...contactForm.getInputProps("label")}
            />
            <Group justify="flex-end" gap="sm" mt="xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => setContactModalOpen(false)}
              >
                {t("kb.common.cancel")}
              </Button>
              <Button type="submit" loading={savingContact}>
                {t("kb.common.save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </FormModal>

      <ConfirmModal
        opened={deletingContact !== null}
        title={t("kb.common.confirmDeleteTitle")}
        body={t("kb.common.confirmDeleteBody", {
          name: deletingContact?.value ?? "",
        })}
        confirmLabel={t("kb.common.delete")}
        cancelLabel={t("kb.common.cancel")}
        loading={deleting}
        error={deleteError}
        onConfirm={() => void handleDeleteContact()}
        onClose={() => {
          setDeletingContact(null);
          setDeleteError(null);
        }}
      />
    </Stack>
  );
}
