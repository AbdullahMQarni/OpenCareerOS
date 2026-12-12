import {
  Alert,
  Box,
  Button,
  Group,
  Menu,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Application,
  type ApplicationStatus,
  type CvVersion,
  applicationSnapshot,
  cvList,
  kbCreate,
  kbDelete,
  kbList,
  kbUpdate,
} from "../api";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";
import { StatCard } from "../components/StatCard";
import { Tag } from "../components/Tag";
import { formatNumber, formatYearMonth } from "../format";
import { resolveLanguage } from "../language";
import {
  APPLICATION_STATUS_ORDER,
  countActiveApplications,
  countByStatus,
  groupApplicationsByStatus,
  isNextActionOverdue,
} from "./applicationsHelpers";

export interface PageProps {
  greetingLine: string;
  topSlot?: ReactNode;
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

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ApplicationsPage({ greetingLine, topSlot }: PageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [applications, setApplications] = useState<Application[]>([]);
  const [cvs, setCvs] = useState<CvVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Application | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState(false);

  const statusLabelKey: Record<ApplicationStatus, string> = {
    saved: "applicationsPage.statusSaved",
    applied: "applicationsPage.statusApplied",
    interview: "applicationsPage.statusInterview",
    offer: "applicationsPage.statusOffer",
    rejected: "applicationsPage.statusRejected",
    withdrawn: "applicationsPage.statusWithdrawn",
  };
  const statusLabel = (status: ApplicationStatus) =>
    t(
      statusLabelKey[status] as
        | "applicationsPage.statusSaved"
        | "applicationsPage.statusApplied"
        | "applicationsPage.statusInterview"
        | "applicationsPage.statusOffer"
        | "applicationsPage.statusRejected"
        | "applicationsPage.statusWithdrawn",
    );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [apps, cvRows] = await Promise.all([
        kbList("applications"),
        cvList(),
      ]);
      setApplications(apps);
      setCvs(cvRows);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const form = useForm({
    initialValues: {
      company: "",
      role: "",
      url: "",
      status: "saved" as ApplicationStatus,
      applied_on: "",
      next_action: "",
      next_action_on: "",
      notes: "",
      cv_version_id: "",
    },
    validate: {
      company: (v) => (v.trim() ? null : t("applicationsPage.companyRequired")),
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.reset();
    form.setFieldValue("status", "saved");
    setSaveFailed(false);
    setModalOpen(true);
  };

  const openEdit = (app: Application) => {
    setEditing(app);
    form.setValues({
      company: app.company,
      role: app.role ?? "",
      url: app.url ?? "",
      status: app.status,
      applied_on: app.applied_on ?? "",
      next_action: app.next_action ?? "",
      next_action_on: app.next_action_on ?? "",
      notes: app.notes ?? "",
      cv_version_id: app.cv_version_id ?? "",
    });
    setSaveFailed(false);
    setModalOpen(true);
  };

  const cvSelectData = useMemo(
    () => [
      { value: "", label: t("applicationsPage.cvNone") },
      ...cvs.map((cv) => ({ value: cv.id, label: cv.name })),
    ],
    [cvs, t],
  );

  const statusSelectData = APPLICATION_STATUS_ORDER.map((status) => ({
    value: status,
    label: statusLabel(status),
  }));

  const submit = form.onSubmit(async (values) => {
    setSaving(true);
    setSaveFailed(false);
    const payload = {
      company: values.company.trim(),
      role: values.role.trim() || null,
      url: values.url.trim() || null,
      status: values.status,
      applied_on: values.applied_on || null,
      next_action: values.next_action.trim() || null,
      next_action_on: values.next_action_on || null,
      notes: values.notes.trim() || null,
      cv_version_id: values.cv_version_id || null,
    };
    try {
      let saved: Application;
      if (editing) {
        saved = await kbUpdate("applications", editing.id, payload);
      } else {
        saved = await kbCreate("applications", payload);
      }
      if (values.cv_version_id) {
        await applicationSnapshot(saved.id, values.cv_version_id);
      }
      setModalOpen(false);
      await load();
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  });

  const changeStatus = async (app: Application, status: ApplicationStatus) => {
    try {
      await kbUpdate("applications", app.id, {
        company: app.company,
        role: app.role,
        url: app.url,
        status,
        applied_on: app.applied_on,
        next_action: app.next_action,
        next_action_on: app.next_action_on,
        notes: app.notes,
        cv_version_id: app.cv_version_id,
      });
      await load();
    } catch {
      setLoadFailed(true);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kbDelete("applications", deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch {
      setLoadFailed(true);
    } finally {
      setDeleting(false);
    }
  };

  const groups = groupApplicationsByStatus(applications);
  const today = todayIso();

  const renderCard = (app: Application) => {
    const overdue = isNextActionOverdue(app.next_action_on, today);
    const followUp = app.next_action
      ? app.next_action_on
        ? `${app.next_action} · ${formatYearMonth(app.next_action_on, language)}`
        : app.next_action
      : app.next_action_on
        ? formatYearMonth(app.next_action_on, language)
        : undefined;

    return (
      <Box
        key={app.id}
        component="article"
        style={{
          backgroundColor: "var(--ocos-paper)",
          borderRadius: "var(--ocos-radius-card)",
          padding: "16px 18px",
        }}
      >
        <Stack gap={8}>
          <Group justify="space-between" align="flex-start" wrap="nowrap">
            <Stack gap={4} style={{ minWidth: 0, flex: 1 }}>
              <Title order={3} dir="auto" style={{ fontSize: "17px" }}>
                <bdi>{app.company}</bdi>
              </Title>
              {app.role && (
                <Text dir="auto" size="sm" c="var(--ocos-text-muted)">
                  <bdi>{app.role}</bdi>
                </Text>
              )}
            </Stack>
            <Menu withinPortal position="bottom-end">
              <Menu.Target>
                <Button
                  variant="subtle"
                  size="compact-sm"
                  aria-label={t("applicationsPage.changeStatus")}
                >
                  {statusLabel(app.status)}
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {APPLICATION_STATUS_ORDER.map((status) => (
                  <Menu.Item
                    key={status}
                    onClick={() => void changeStatus(app, status)}
                  >
                    {statusLabel(status)}
                  </Menu.Item>
                ))}
                <Menu.Divider />
                <Menu.Item onClick={() => openEdit(app)}>
                  {t("applicationsPage.editApplication")}
                </Menu.Item>
                <Menu.Item color="red" onClick={() => setDeleteTarget(app)}>
                  {t("applicationsPage.delete")}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>

          {app.applied_on && (
            <Text size="sm" c="var(--ocos-text-muted)">
              {t("applicationsPage.appliedOn")}:{" "}
              {formatYearMonth(app.applied_on, language)}
            </Text>
          )}

          {followUp && (
            <Group gap={8}>
              <Text size="sm">{followUp}</Text>
              {overdue && (
                <Tag variant="attention">{t("applicationsPage.overdue")}</Tag>
              )}
            </Group>
          )}
        </Stack>
      </Box>
    );
  };

  return (
    <Stack gap="xl">
      <Hero
        greetingLine={greetingLine}
        headline={t("applicationsPage.headline")}
        actionLabel={t("applicationsPage.addApplication")}
        onAction={openCreate}
        topSlot={topSlot}
      />

      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
        <StatCard
          variant="saffron"
          label={t("applicationsPage.statActive")}
          value={formatNumber(countActiveApplications(applications), language)}
        />
        <StatCard
          variant="neutral"
          label={t("applicationsPage.statInterviews")}
          value={formatNumber(
            countByStatus(applications, "interview"),
            language,
          )}
        />
        <StatCard
          variant="sage"
          label={t("applicationsPage.statOffers")}
          value={formatNumber(countByStatus(applications, "offer"), language)}
        />
      </SimpleGrid>

      {loadFailed && (
        <Alert
          role="alert"
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-coral-tint)",
            color: "var(--ocos-coral-tint-text)",
          }}
        >
          <Group justify="space-between" wrap="wrap">
            <Text size="sm">{t("applicationsPage.loadError")}</Text>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              {t("applicationsPage.retry")}
            </Button>
          </Group>
        </Alert>
      )}

      {loading ? (
        <Text c="var(--ocos-text-muted)">{t("applicationsPage.loading")}</Text>
      ) : !loadFailed && applications.length === 0 ? (
        <EmptyState
          title={t("applicationsPage.emptyTitle")}
          body={t("applicationsPage.emptyBody")}
          actionLabel={t("applicationsPage.addApplication")}
          onAction={openCreate}
        />
      ) : (
        <Stack gap="xl">
          {APPLICATION_STATUS_ORDER.map((status) => {
            const items = groups[status];
            if (items.length === 0) return null;
            return (
              <Stack key={status} gap="md">
                <Title order={2} style={{ fontSize: "20px" }}>
                  {statusLabel(status)} ({formatNumber(items.length, language)})
                </Title>
                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                  {items.map(renderCard)}
                </SimpleGrid>
              </Stack>
            );
          })}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? t("applicationsPage.editApplication")
            : t("applicationsPage.addApplication")
        }
        radius="lg"
        size="lg"
        styles={modalSurface}
      >
        <form onSubmit={submit}>
          <Stack gap="md">
            {saveFailed && (
              <Alert
                role="alert"
                radius="md"
                style={{
                  backgroundColor: "var(--ocos-coral-tint)",
                  color: "var(--ocos-coral-tint-text)",
                }}
              >
                {t("applicationsPage.saveError")}
              </Alert>
            )}
            <TextInput
              label={t("applicationsPage.company")}
              required
              dir="auto"
              {...form.getInputProps("company")}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label={t("applicationsPage.role")}
                dir="auto"
                {...form.getInputProps("role")}
              />
              <TextInput
                label={t("applicationsPage.url")}
                dir="auto"
                {...form.getInputProps("url")}
              />
            </SimpleGrid>
            <Select
              label={t("applicationsPage.status")}
              data={statusSelectData}
              {...form.getInputProps("status")}
            />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                type="date"
                label={t("applicationsPage.appliedOn")}
                {...form.getInputProps("applied_on")}
              />
              <Select
                label={t("applicationsPage.cvVersion")}
                data={cvSelectData}
                {...form.getInputProps("cv_version_id")}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label={t("applicationsPage.nextAction")}
                dir="auto"
                {...form.getInputProps("next_action")}
              />
              <TextInput
                type="date"
                label={t("applicationsPage.nextActionOn")}
                {...form.getInputProps("next_action_on")}
              />
            </SimpleGrid>
            <Textarea
              label={t("applicationsPage.notes")}
              dir="auto"
              autosize
              minRows={3}
              {...form.getInputProps("notes")}
            />
            <Group justify="flex-end" gap="sm">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                {t("applicationsPage.cancel")}
              </Button>
              <Button type="submit" loading={saving}>
                {t("applicationsPage.save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal
        opened={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={t("applicationsPage.deleteConfirmTitle")}
        radius="lg"
        styles={modalSurface}
      >
        <Stack gap="md">
          <Text size="sm">{t("applicationsPage.deleteConfirmBody")}</Text>
          <Group justify="flex-end" gap="sm">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              {t("applicationsPage.cancel")}
            </Button>
            <Button
              color="red"
              loading={deleting}
              onClick={() => void confirmDelete()}
              style={{
                backgroundColor: "var(--ocos-coral-tint)",
                color: "var(--ocos-danger)",
              }}
            >
              {t("applicationsPage.delete")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
