import {
  Alert,
  Box,
  Button,
  Group,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Switch,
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
  type CvFactType,
  type CvItem,
  type CvVersion,
  cvCreate,
  cvExportPdf,
  cvItemAdd,
  cvItemDelete,
  cvItemSetOverride,
  cvItems,
  cvItemUpdate,
  cvList,
  cvResolve,
  cvUpdate,
  type KbEntity,
  kbList,
  type ResolvedCv,
} from "../api";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";
import { RecordCard } from "../components/RecordCard";
import { Tag } from "../components/Tag";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";
import {
  computeSortReorder,
  factDisplayTitle,
  hasOverrides,
  itemsForSection,
  overrideTextFieldsForType,
  parseSectionOrder,
} from "./cvHelpers";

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

const KB_ENTITY_FOR_FACT: Record<CvFactType, KbEntity> = {
  positions: "positions",
  education: "education",
  skills: "skills",
  languages: "languages",
  projects: "projects",
  certificates: "certificates",
  achievements: "achievements",
};

const SECTION_LABEL_KEY: Record<CvFactType, string> = {
  positions: "cvPage.sectionPositions",
  education: "cvPage.sectionEducation",
  skills: "cvPage.sectionSkills",
  languages: "cvPage.sectionLanguages",
  projects: "cvPage.sectionProjects",
  certificates: "cvPage.sectionCertificates",
  achievements: "cvPage.sectionAchievements",
};

type KbRow = { id: string } & Record<string, unknown>;

export function CvsPage({ greetingLine, topSlot }: PageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [cvs, setCvs] = useState<CvVersion[]>([]);
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedCv, setSelectedCv] = useState<CvVersion | null>(null);
  const [cvItemRows, setCvItemRows] = useState<CvItem[]>([]);
  const [resolved, setResolved] = useState<ResolvedCv | null>(null);
  const [kbByType, setKbByType] = useState<
    Partial<Record<CvFactType, KbRow[]>>
  >({});
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [overrideItem, setOverrideItem] = useState<CvItem | null>(null);
  const [overrideDraft, setOverrideDraft] = useState<Record<string, string>>(
    {},
  );
  const [pickerType, setPickerType] = useState<CvFactType | null>(null);
  const [pickerValue, setPickerValue] = useState<string | null>(null);

  const createForm = useForm({
    initialValues: { name: "", language: "ar" as "ar" | "en" },
    validate: {
      name: (v) => (v.trim() ? null : t("cvPage.nameRequired")),
    },
  });

  const loadList = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const rows = await cvList();
      setCvs(rows);
      const countsEntries = await Promise.all(
        rows.map(async (cv) => {
          const items = await cvItems(cv.id);
          return [cv.id, items.length] as const;
        }),
      );
      setItemCounts(Object.fromEntries(countsEntries));
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const loadDetail = useCallback(async (cvId: string) => {
    setDetailLoading(true);
    setDetailError(false);
    try {
      const [cvRows, items, resolvedCv] = await Promise.all([
        cvList(),
        cvItems(cvId),
        cvResolve(cvId),
      ]);
      const cv = cvRows.find((row) => row.id === cvId) ?? null;
      setSelectedCv(cv);
      setCvItemRows(items);
      setResolved(resolvedCv);

      const factTypes = parseSectionOrder(cv?.section_order ?? "[]");
      const kbEntries = await Promise.all(
        factTypes.map(async (factType) => {
          const entity = KB_ENTITY_FOR_FACT[factType];
          const rows = (await kbList(entity)) as unknown as KbRow[];
          return [factType, rows] as const;
        }),
      );
      setKbByType(Object.fromEntries(kbEntries));
    } catch {
      setDetailError(true);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const openCv = (id: string) => {
    setSelectedId(id);
    setExportError(null);
    setExportNotice(null);
  };

  const backToList = () => {
    setSelectedId(null);
    setSelectedCv(null);
    setCvItemRows([]);
    setResolved(null);
    void loadList();
  };

  const createCv = createForm.onSubmit(async (values) => {
    setCreating(true);
    setCreateFailed(false);
    try {
      const created = await cvCreate({
        name: values.name.trim(),
        language: values.language,
      });
      createForm.reset();
      setCreateOpen(false);
      setSelectedId(created.id);
    } catch {
      setCreateFailed(true);
    } finally {
      setCreating(false);
    }
  });

  const refreshDetail = async () => {
    if (selectedId) await loadDetail(selectedId);
  };

  const togglePreserve = async (checked: boolean) => {
    if (!selectedCv) return;
    try {
      const order = parseSectionOrder(selectedCv.section_order);
      await cvUpdate(selectedCv.id, {
        name: selectedCv.name,
        language: selectedCv.language as "ar" | "en",
        template_id: selectedCv.template_id,
        section_order: order,
        preserve_diacritics: checked,
      });
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const handleExport = async () => {
    if (!selectedId) return;
    setExporting(true);
    setExportError(null);
    setExportNotice(null);
    try {
      const path = await cvExportPdf(selectedId);
      setExportNotice(
        path
          ? t("cvPage.exportSuccess", { path })
          : t("cvPage.exportCancelled"),
      );
    } catch {
      setExportError(t("cvPage.exportError"));
    } finally {
      setExporting(false);
    }
  };

  const addFromKb = async () => {
    if (!selectedId || !pickerType || !pickerValue) return;
    const sectionItems = itemsForSection(cvItemRows, pickerType);
    const maxOrder = sectionItems.reduce(
      (max, item) => Math.max(max, item.sort_order),
      -1,
    );
    try {
      await cvItemAdd(selectedId, pickerType, pickerValue, maxOrder + 1);
      setPickerType(null);
      setPickerValue(null);
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const toggleHidden = async (item: CvItem) => {
    try {
      await cvItemUpdate(item.id, { hidden: !item.hidden });
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const removeItem = async (item: CvItem) => {
    try {
      await cvItemDelete(item.id);
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const moveItem = async (item: CvItem, direction: "up" | "down") => {
    const ordered = itemsForSection(cvItemRows, item.fact_type).map((row) => ({
      id: row.id,
      sort_order: row.sort_order,
    }));
    const updates = computeSortReorder(ordered, item.id, direction);
    if (!updates) return;
    try {
      await Promise.all(
        updates.map((u) => cvItemUpdate(u.id, { sort_order: u.sort_order })),
      );
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const openOverride = (item: CvItem, factData: Record<string, unknown>) => {
    const fields = overrideTextFieldsForType(item.fact_type);
    let existing: Record<string, unknown> = {};
    if (item.overrides_json) {
      try {
        existing = JSON.parse(item.overrides_json) as Record<string, unknown>;
      } catch {
        existing = {};
      }
    }
    const draft: Record<string, string> = {};
    for (const field of fields) {
      const fromOverride = existing[field];
      if (typeof fromOverride === "string") {
        draft[field] = fromOverride;
      } else if (typeof factData[field] === "string") {
        draft[field] = factData[field] as string;
      } else {
        draft[field] = "";
      }
    }
    setOverrideDraft(draft);
    setOverrideItem(item);
  };

  const saveOverride = async () => {
    if (!overrideItem) return;
    const fields = overrideTextFieldsForType(overrideItem.fact_type);
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      payload[field] = overrideDraft[field]?.trim() || null;
    }
    try {
      await cvItemSetOverride(overrideItem.id, payload);
      setOverrideItem(null);
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const clearOverrideFields = async (item: CvItem) => {
    const fields = overrideTextFieldsForType(item.fact_type);
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      payload[field] = null;
    }
    try {
      await cvItemSetOverride(item.id, payload);
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const sectionOrder = useMemo(
    () => parseSectionOrder(selectedCv?.section_order ?? "[]"),
    [selectedCv?.section_order],
  );

  const resolvedByKey = useMemo(() => {
    const map = new Map<string, Record<string, unknown>>();
    if (resolved) {
      for (const item of resolved.items) {
        map.set(`${item.fact_type}:${item.fact_id}`, item.data);
      }
    }
    return map;
  }, [resolved]);

  const languageTag = (lang: string) =>
    lang === "en" ? t("cvPage.langEn") : t("cvPage.langAr");

  const listView = (
    <>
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
            <Text size="sm">{t("cvPage.loadError")}</Text>
            <Button variant="outline" size="sm" onClick={() => void loadList()}>
              {t("cvPage.retry")}
            </Button>
          </Group>
        </Alert>
      )}

      {loading ? (
        <Text c="var(--ocos-text-muted)">{t("cvPage.loading")}</Text>
      ) : !loadFailed && cvs.length === 0 ? (
        <EmptyState
          title={t("cvPage.emptyTitle")}
          body={t("cvPage.emptyBody")}
          actionLabel={t("cvPage.createCv")}
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
          {cvs.map((cv) => (
            <Box
              key={cv.id}
              component="button"
              type="button"
              onClick={() => openCv(cv.id)}
              style={{
                cursor: "pointer",
                border: "none",
                padding: 0,
                background: "none",
                textAlign: "inherit",
                width: "100%",
              }}
            >
              <RecordCard
                year={formatNumber(itemCounts[cv.id] ?? 0, language, {
                  useGrouping: false,
                })}
                title={cv.name}
                meta={t("cvPage.itemCount", {
                  count: formatNumber(itemCounts[cv.id] ?? 0, language),
                })}
                tags={[{ label: languageTag(cv.language), variant: "neutral" }]}
              />
            </Box>
          ))}
        </SimpleGrid>
      )}
    </>
  );

  const renderPreview = () => {
    if (!resolved) return null;
    return (
      <Box
        style={{
          backgroundColor: "var(--ocos-paper)",
          borderRadius: "var(--ocos-radius-card)",
          padding: "20px 22px",
        }}
      >
        <Title order={2} mb="md" style={{ fontSize: "20px" }}>
          {t("cvPage.preview")}
        </Title>
        <Stack gap="lg">
          {sectionOrder.map((section) => {
            const sectionItems = resolved.items
              .filter((item) => item.fact_type === section)
              .sort((a, b) => a.sort_order - b.sort_order);
            if (sectionItems.length === 0) return null;
            return (
              <Stack key={section} gap="sm">
                <Text fw={700}>{t(SECTION_LABEL_KEY[section])}</Text>
                {sectionItems.map((item) => (
                  <Box key={`${item.fact_type}:${item.fact_id}`} dir="auto">
                    <Text fw={600}>{factDisplayTitle(section, item.data)}</Text>
                    {overrideTextFieldsForType(section).map((field) => {
                      const value = item.data[field];
                      if (typeof value !== "string" || !value.trim())
                        return null;
                      return (
                        <Text
                          key={field}
                          size="sm"
                          style={{ whiteSpace: "pre-wrap" }}
                        >
                          {value}
                        </Text>
                      );
                    })}
                  </Box>
                ))}
              </Stack>
            );
          })}
        </Stack>
      </Box>
    );
  };

  const detailView = selectedId && (
    <Stack gap="xl">
      <Button variant="outline" onClick={backToList}>
        {t("cvPage.backToList")}
      </Button>

      {detailError && (
        <Alert
          role="alert"
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-coral-tint)",
            color: "var(--ocos-coral-tint-text)",
          }}
        >
          {t("cvPage.saveError")}
        </Alert>
      )}

      {exportError && (
        <Alert
          role="alert"
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-coral-tint)",
            color: "var(--ocos-coral-tint-text)",
          }}
        >
          {exportError}
        </Alert>
      )}

      {exportNotice && (
        <Alert
          radius="lg"
          style={{
            backgroundColor: "var(--ocos-sage-tint)",
            color: "var(--ocos-sage-tint-text)",
          }}
        >
          <Text size="sm" style={{ overflowWrap: "anywhere" }}>
            {exportNotice}
          </Text>
        </Alert>
      )}

      {detailLoading ? (
        <Text c="var(--ocos-text-muted)">{t("cvPage.loading")}</Text>
      ) : (
        selectedCv && (
          <>
            <Group justify="space-between" align="flex-end" wrap="wrap">
              <Stack gap={4}>
                <Title order={2}>{selectedCv.name}</Title>
                <Tag>{languageTag(selectedCv.language)}</Tag>
              </Stack>
              <Button loading={exporting} onClick={() => void handleExport()}>
                {t("cvPage.exportPdf")}
              </Button>
            </Group>

            <Switch
              checked={selectedCv.preserve_diacritics}
              onChange={(e) => void togglePreserve(e.currentTarget.checked)}
              label={t("cvPage.preserveDiacritics")}
              description={t("cvPage.preserveDiacriticsHint")}
            />

            <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="lg">
              <Stack gap="lg">
                <Title order={2} style={{ fontSize: "20px" }}>
                  {t("cvPage.sections")}
                </Title>
                {sectionOrder.map((factType) => {
                  const sectionItems = itemsForSection(cvItemRows, factType);
                  const inCv = new Set(sectionItems.map((i) => i.fact_id));
                  const available = (kbByType[factType] ?? []).filter(
                    (row) => !inCv.has(row.id),
                  );
                  return (
                    <Box
                      key={factType}
                      style={{
                        backgroundColor: "var(--ocos-paper)",
                        borderRadius: "var(--ocos-radius-card)",
                        padding: "16px 18px",
                      }}
                    >
                      <Stack gap="sm">
                        <Group justify="space-between">
                          <Title order={3} style={{ fontSize: "17px" }}>
                            {t(SECTION_LABEL_KEY[factType])}
                          </Title>
                          <Button
                            size="compact-sm"
                            variant="outline"
                            disabled={available.length === 0}
                            onClick={() => {
                              setPickerType(factType);
                              setPickerValue(null);
                            }}
                          >
                            {t("cvPage.addFromKb")}
                          </Button>
                        </Group>
                        {sectionItems.length === 0 ? (
                          <Text size="sm" c="var(--ocos-text-muted)">
                            {t("cvPage.sectionEmpty")}
                          </Text>
                        ) : (
                          sectionItems.map((item) => {
                            const data =
                              resolvedByKey.get(
                                `${item.fact_type}:${item.fact_id}`,
                              ) ?? {};
                            const title = factDisplayTitle(
                              item.fact_type,
                              data,
                            );
                            return (
                              <Box
                                key={item.id}
                                style={{
                                  borderBlockStart:
                                    "1px solid var(--ocos-sand)",
                                  paddingBlockStart: "12px",
                                }}
                              >
                                <Stack gap={8}>
                                  <Group justify="space-between" wrap="wrap">
                                    <Group gap={8}>
                                      <Text fw={600} dir="auto">
                                        {title}
                                      </Text>
                                      {item.hidden && (
                                        <Tag variant="attention">
                                          {t("cvPage.hiddenLabel")}
                                        </Tag>
                                      )}
                                      {hasOverrides(item.overrides_json) && (
                                        <Tag variant="positive">
                                          {t("cvPage.overrideTag")}
                                        </Tag>
                                      )}
                                    </Group>
                                    <Group gap={4} wrap="wrap">
                                      <Button
                                        size="compact-xs"
                                        variant="subtle"
                                        onClick={() => void toggleHidden(item)}
                                        aria-label={
                                          item.hidden
                                            ? t("cvPage.showItem")
                                            : t("cvPage.hideItem")
                                        }
                                      >
                                        {item.hidden
                                          ? t("cvPage.showItem")
                                          : t("cvPage.hideItem")}
                                      </Button>
                                      <Button
                                        size="compact-xs"
                                        variant="subtle"
                                        onClick={() =>
                                          void moveItem(item, "up")
                                        }
                                        aria-label={t("cvPage.moveUp")}
                                      >
                                        {t("cvPage.moveUp")}
                                      </Button>
                                      <Button
                                        size="compact-xs"
                                        variant="subtle"
                                        onClick={() =>
                                          void moveItem(item, "down")
                                        }
                                        aria-label={t("cvPage.moveDown")}
                                      >
                                        {t("cvPage.moveDown")}
                                      </Button>
                                      <Button
                                        size="compact-xs"
                                        variant="subtle"
                                        color="red"
                                        onClick={() => void removeItem(item)}
                                      >
                                        {t("cvPage.removeItem")}
                                      </Button>
                                    </Group>
                                  </Group>
                                  {overrideTextFieldsForType(item.fact_type)
                                    .length > 0 && (
                                    <Group gap="sm">
                                      <Button
                                        size="compact-sm"
                                        variant="outline"
                                        onClick={() => openOverride(item, data)}
                                      >
                                        {t("cvPage.overrideTitle")}
                                      </Button>
                                      {hasOverrides(item.overrides_json) && (
                                        <Button
                                          size="compact-sm"
                                          variant="subtle"
                                          onClick={() =>
                                            void clearOverrideFields(item)
                                          }
                                        >
                                          {t("cvPage.clearOverride")}
                                        </Button>
                                      )}
                                    </Group>
                                  )}
                                </Stack>
                              </Box>
                            );
                          })
                        )}
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
              {renderPreview()}
            </SimpleGrid>
          </>
        )
      )}
    </Stack>
  );

  return (
    <Stack gap="xl">
      {!selectedId ? (
        <Hero
          greetingLine={greetingLine}
          headline={t("cvPage.headline")}
          actionLabel={t("cvPage.createCv")}
          onAction={() => setCreateOpen(true)}
          topSlot={topSlot}
        />
      ) : (
        <Hero
          greetingLine={greetingLine}
          headline={selectedCv?.name ?? t("cvPage.headline")}
          topSlot={topSlot}
        />
      )}

      {selectedId ? detailView : listView}

      <Modal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("cvPage.newCv")}
        radius="lg"
        styles={modalSurface}
      >
        <form onSubmit={createCv}>
          <Stack gap="md">
            {createFailed && (
              <Alert
                role="alert"
                radius="md"
                style={{
                  backgroundColor: "var(--ocos-coral-tint)",
                  color: "var(--ocos-coral-tint-text)",
                }}
              >
                {t("cvPage.saveError")}
              </Alert>
            )}
            <TextInput
              label={t("cvPage.cvName")}
              required
              dir="auto"
              {...createForm.getInputProps("name")}
            />
            <Select
              label={t("cvPage.cvLanguage")}
              data={[
                { value: "ar", label: t("cvPage.langAr") },
                { value: "en", label: t("cvPage.langEn") },
              ]}
              {...createForm.getInputProps("language")}
            />
            <Group justify="flex-end" gap="sm">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                {t("cvPage.cancel")}
              </Button>
              <Button type="submit" loading={creating}>
                {t("cvPage.save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal
        opened={pickerType !== null}
        onClose={() => {
          setPickerType(null);
          setPickerValue(null);
        }}
        title={t("cvPage.addFromKb")}
        radius="lg"
        styles={modalSurface}
      >
        <Stack gap="md">
          <Select
            label={t("cvPage.pickFact")}
            placeholder={t("cvPage.pickFact")}
            value={pickerValue}
            onChange={setPickerValue}
            data={(pickerType
              ? (kbByType[pickerType] ?? []).filter((row) => {
                  const sectionItems = itemsForSection(cvItemRows, pickerType);
                  return !sectionItems.some((i) => i.fact_id === row.id);
                })
              : []
            ).map((row) => ({
              value: row.id,
              label: factDisplayTitle(
                pickerType ?? "skills",
                row as Record<string, unknown>,
              ),
            }))}
          />
          <Group justify="flex-end" gap="sm">
            <Button
              variant="outline"
              onClick={() => {
                setPickerType(null);
                setPickerValue(null);
              }}
            >
              {t("cvPage.cancel")}
            </Button>
            <Button disabled={!pickerValue} onClick={() => void addFromKb()}>
              {t("cvPage.save")}
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={overrideItem !== null}
        onClose={() => setOverrideItem(null)}
        title={t("cvPage.overrideTitle")}
        radius="lg"
        size="lg"
        styles={modalSurface}
      >
        <Stack gap="md">
          <Text size="sm" c="var(--ocos-text-muted)">
            {t("cvPage.overrideHint")}
          </Text>
          {overrideItem &&
            overrideTextFieldsForType(overrideItem.fact_type).map((field) => (
              <Textarea
                key={field}
                label={field === "text" ? t("description") : t("description")}
                dir="auto"
                autosize
                minRows={4}
                value={overrideDraft[field] ?? ""}
                onChange={(e) =>
                  setOverrideDraft((prev) => ({
                    ...prev,
                    [field]: e.currentTarget.value,
                  }))
                }
              />
            ))}
          <Group justify="flex-end" gap="sm">
            <Button variant="outline" onClick={() => setOverrideItem(null)}>
              {t("cvPage.cancel")}
            </Button>
            <Button onClick={() => void saveOverride()}>
              {t("cvPage.save")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
