import {
  Alert,
  Box,
  Button,
  Group,
  Loader,
  Modal,
  Paper,
  SegmentedControl,
  Select,
  Slider,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CV_LAYOUT_LIMITS,
  type CvFactType,
  type CvItem,
  type CvLayout,
  type CvTemplate,
  type CvVersion,
  cvCreate,
  cvDelete,
  cvDuplicate,
  cvExportPdf,
  cvItemAdd,
  cvItemDelete,
  cvItemSetOverride,
  cvItems,
  cvItemUpdate,
  cvList,
  cvPreview,
  cvResolve,
  cvUpdate,
  DEFAULT_CV_LAYOUT,
  type KbEntity,
  kbList,
  type NewCvVersion,
  type ResolvedCv,
  type TemplateList,
  templateList,
} from "../api";
import { EmptyState } from "../components/EmptyState";
import { Hero } from "../components/Hero";
import { RecordCard } from "../components/RecordCard";
import { Tag } from "../components/Tag";
import { formatNumber } from "../format";
import { resolveLanguage } from "../language";
import { ClaimsPanel } from "./ClaimsPanel";
import {
  clampLayout,
  computeSortReorder,
  factDisplayTitle,
  hasOverrides,
  itemsForSection,
  overrideTextFieldsForType,
  parseLayout,
  parseSectionOrder,
} from "./cvHelpers";

function newCvVersionPayload(cv: CvVersion, layout: CvLayout): NewCvVersion {
  return {
    name: cv.name,
    language: cv.language as "ar" | "en",
    template_id: cv.template_id,
    section_order: parseSectionOrder(cv.section_order),
    preserve_diacritics: cv.preserve_diacritics,
    layout,
  };
}

export interface PageProps {
  greetingLine: string;
  topSlot?: ReactNode;
  initialCvId?: string | null;
  onInitialCvConsumed?: () => void;
  onOpenFact?: (kind: string, id: string) => void;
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

export function CvsPage({
  greetingLine,
  topSlot,
  initialCvId,
  onInitialCvConsumed,
  onOpenFact,
}: PageProps) {
  const { t, i18n } = useTranslation();
  const language = resolveLanguage(i18n.language);

  const [cvs, setCvs] = useState<CvVersion[]>([]);
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const [versionModal, setVersionModal] = useState<"rename" | "delete" | null>(
    null,
  );
  const [versionBusy, setVersionBusy] = useState(false);
  const [versionError, setVersionError] = useState(false);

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
  const [layoutDraft, setLayoutDraft] = useState<CvLayout>(DEFAULT_CV_LAYOUT);
  const [layoutSaving, setLayoutSaving] = useState(false);
  const [previewPages, setPreviewPages] = useState<string[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  /** null = no error; otherwise the renderer's message (may be empty). */
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<TemplateList | null>(null);

  const layoutSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const layoutDraftRef = useRef(layoutDraft);
  layoutDraftRef.current = layoutDraft;
  const previewRequestRef = useRef(0);
  const selectedCvRef = useRef(selectedCv);
  selectedCvRef.current = selectedCv;

  const createForm = useForm({
    initialValues: { name: "", language: "ar" as "ar" | "en" },
    validate: {
      name: (v) => (v.trim() ? null : t("cvPage.nameRequired")),
    },
  });

  const renameForm = useForm({
    initialValues: { name: "" },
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

  const fetchPreview = useCallback(async (cvId: string) => {
    const requestId = ++previewRequestRef.current;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const pages = await cvPreview(cvId);
      if (requestId !== previewRequestRef.current) return;
      setPreviewPages(pages);
    } catch (error) {
      if (requestId !== previewRequestRef.current) return;
      setPreviewPages([]); // a stale preview under the error would look current
      setPreviewError(typeof error === "string" ? error : "");
    } finally {
      if (requestId === previewRequestRef.current) {
        setPreviewLoading(false);
      }
    }
  }, []);

  const loadDetail = useCallback(
    async (cvId: string) => {
      setDetailLoading(true);
      setDetailError(false);
      try {
        const [cvRows, items, resolvedCv, templateRows] = await Promise.all([
          cvList(),
          cvItems(cvId),
          cvResolve(cvId),
          templateList(),
        ]);
        setTemplates(templateRows);
        const cv = cvRows.find((row) => row.id === cvId) ?? null;
        setSelectedCv(cv);
        setCvItemRows(items);
        setResolved(resolvedCv);
        if (cv) {
          setLayoutDraft(parseLayout(cv.layout_json));
        }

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
      void fetchPreview(cvId);
    },
    [fetchPreview],
  );

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const openCv = (id: string) => {
    setSelectedId(id);
    setExportError(null);
    setExportNotice(null);
    setPreviewPages([]);
    setPreviewError(null);
    previewRequestRef.current += 1;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: openCv is stable for deep-link id only
  useEffect(() => {
    if (initialCvId) {
      openCv(initialCvId);
      onInitialCvConsumed?.();
    }
  }, [initialCvId, onInitialCvConsumed]);

  const backToList = () => {
    if (layoutSaveTimerRef.current) {
      clearTimeout(layoutSaveTimerRef.current);
      layoutSaveTimerRef.current = null;
    }
    previewRequestRef.current += 1;
    setSelectedId(null);
    setSelectedCv(null);
    setCvItemRows([]);
    setResolved(null);
    setPreviewPages([]);
    void loadList();
  };

  useEffect(() => {
    return () => {
      if (layoutSaveTimerRef.current) {
        clearTimeout(layoutSaveTimerRef.current);
      }
    };
  }, []);

  const persistLayout = useCallback(
    async (layout: CvLayout) => {
      const cv = selectedCvRef.current;
      if (!cv) return;
      setLayoutSaving(true);
      setDetailError(false);
      try {
        const updated = await cvUpdate(cv.id, newCvVersionPayload(cv, layout));
        setSelectedCv(updated);
        selectedCvRef.current = updated;
        await fetchPreview(cv.id);
      } catch {
        setDetailError(true);
      } finally {
        setLayoutSaving(false);
      }
    },
    [fetchPreview],
  );

  const scheduleLayoutSave = useCallback(
    (next: CvLayout) => {
      setLayoutDraft(next);
      if (layoutSaveTimerRef.current) {
        clearTimeout(layoutSaveTimerRef.current);
      }
      layoutSaveTimerRef.current = setTimeout(() => {
        layoutSaveTimerRef.current = null;
        void persistLayout(layoutDraftRef.current);
      }, 400);
    },
    [persistLayout],
  );

  const applyLayoutPatch = useCallback(
    (patch: Partial<CvLayout>) => {
      scheduleLayoutSave(clampLayout({ ...layoutDraftRef.current, ...patch }));
    },
    [scheduleLayoutSave],
  );

  const resetLayout = useCallback(() => {
    scheduleLayoutSave({ ...DEFAULT_CV_LAYOUT });
  }, [scheduleLayoutSave]);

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

  const clearLayoutSaveTimer = () => {
    if (layoutSaveTimerRef.current) {
      clearTimeout(layoutSaveTimerRef.current);
      layoutSaveTimerRef.current = null;
    }
  };

  const renameCv = renameForm.onSubmit(async ({ name }) => {
    const cv = selectedCvRef.current;
    if (!cv || versionBusy || layoutSaving) return;
    setVersionBusy(true);
    setVersionError(false);
    clearLayoutSaveTimer();
    try {
      const updated = await cvUpdate(
        cv.id,
        newCvVersionPayload(
          { ...cv, name: name.trim() },
          layoutDraftRef.current,
        ),
      );
      selectedCvRef.current = updated;
      setSelectedCv(updated);
      setVersionModal(null);
      await refreshDetail();
    } catch {
      setVersionError(true);
    } finally {
      setVersionBusy(false);
    }
  });

  const duplicateCv = async () => {
    const cv = selectedCvRef.current;
    if (!cv || versionBusy || layoutSaving) return;
    setVersionBusy(true);
    setDetailError(false);
    try {
      // Flush a pending layout edit before copying the stored version.
      if (layoutSaveTimerRef.current) {
        clearLayoutSaveTimer();
        const updated = await cvUpdate(
          cv.id,
          newCvVersionPayload(cv, layoutDraftRef.current),
        );
        selectedCvRef.current = updated;
        setSelectedCv(updated);
      }
      const copy = await cvDuplicate(
        cv.id,
        t("cvPage.copyName", { name: cv.name }),
      );
      openCv(copy.id);
    } catch {
      setDetailError(true);
    } finally {
      setVersionBusy(false);
    }
  };

  const deleteCv = async () => {
    if (!selectedId || versionBusy || layoutSaving) return;
    setVersionBusy(true);
    setVersionError(false);
    clearLayoutSaveTimer();
    try {
      await cvDelete(selectedId);
      setVersionModal(null);
      backToList();
    } catch {
      setVersionError(true);
    } finally {
      setVersionBusy(false);
    }
  };

  const changeTemplate = async (templateId: string) => {
    if (!selectedCv) return;
    try {
      await cvUpdate(
        selectedCv.id,
        newCvVersionPayload(
          { ...selectedCv, template_id: templateId },
          layoutDraftRef.current,
        ),
      );
      await refreshDetail();
    } catch {
      setDetailError(true);
    }
  };

  const togglePreserve = async (checked: boolean) => {
    if (!selectedCv) return;
    try {
      await cvUpdate(
        selectedCv.id,
        newCvVersionPayload(
          { ...selectedCv, preserve_diacritics: checked },
          layoutDraftRef.current,
        ),
      );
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
        <div className="ocos-grid">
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
        </div>
      )}
    </>
  );

  const renderLayoutSlider = (
    label: string,
    value: number,
    limits: { min: number; max: number; step: number },
    onChange: (v: number) => void,
    formatLabel: (v: number) => string,
  ) => (
    <Box>
      <Group justify="space-between" mb={6} wrap="nowrap">
        <Text size="sm" fw={500}>
          {label}
        </Text>
        <Text size="sm" c="var(--ocos-text-muted)">
          {formatLabel(value)}
        </Text>
      </Group>
      <Slider
        value={value}
        onChange={onChange}
        onChangeEnd={onChange}
        min={limits.min}
        max={limits.max}
        step={limits.step}
        label={formatLabel}
        color="var(--ocos-saffron-ink)"
        styles={{
          thumb: { borderColor: "var(--ocos-saffron-ink)" },
        }}
      />
    </Box>
  );

  const renderTemplatePicker = () => {
    if (!templates || !selectedCv) return null;
    const cvLanguage = selectedCv.language;
    // "" / "default" are legacy ids for the default ATS template.
    const current = ["", "default"].includes(selectedCv.template_id)
      ? "ats"
      : selectedCv.template_id;
    const label = (tpl: CvTemplate) =>
      tpl.builtin ? tpl.name : `${tpl.name} — ${t("cvPage.templateUser")}`;
    const selected = templates.templates.find((tpl) => tpl.id === current);
    return (
      <Box>
        <Select
          label={t("cvPage.template")}
          value={current}
          allowDeselect={false}
          onChange={(v) => v && v !== current && void changeTemplate(v)}
          data={[
            ...templates.templates.map((tpl) => ({
              value: tpl.id,
              label: label(tpl),
              disabled: !tpl.languages.includes(cvLanguage),
            })),
            // Keep a missing user template visible so the error makes sense.
            ...(selected ? [] : [{ value: current, label: current }]),
          ]}
          description={selected?.description || undefined}
        />
        <Text size="xs" c="var(--ocos-text-muted)" mt="xs">
          {t("cvPage.templateFolder")}{" "}
          <Text
            span
            ff="monospace"
            size="xs"
            style={{ wordBreak: "break-all" }}
          >
            {templates.folder}
          </Text>
        </Text>
        {templates.problems.map((p) => (
          <Text key={p.file} size="xs" c="var(--ocos-danger)" mt={4}>
            {p.file}: {p.error}
          </Text>
        ))}
      </Box>
    );
  };

  const renderLayoutPanel = () => (
    <Paper p="lg" radius="lg" style={{ backgroundColor: "var(--ocos-paper)" }}>
      <Group justify="space-between" mb="md" wrap="wrap">
        <Title order={3} style={{ fontSize: "17px" }}>
          {t("cvPage.layout")}
        </Title>
        <Button size="compact-sm" variant="outline" onClick={resetLayout}>
          {t("cvPage.layoutReset")}
        </Button>
      </Group>
      <Stack gap="lg">
        {renderTemplatePicker()}
        {renderLayoutSlider(
          t("cvPage.layoutFontSize"),
          layoutDraft.font_size_pt,
          CV_LAYOUT_LIMITS.font_size_pt,
          (v) => applyLayoutPatch({ font_size_pt: v }),
          (v) => String(v),
        )}
        {renderLayoutSlider(
          t("cvPage.layoutLineHeight"),
          layoutDraft.line_height,
          CV_LAYOUT_LIMITS.line_height,
          (v) => applyLayoutPatch({ line_height: v }),
          (v) => v.toFixed(2),
        )}
        {renderLayoutSlider(
          t("cvPage.layoutMargin"),
          layoutDraft.margin_mm,
          CV_LAYOUT_LIMITS.margin_mm,
          (v) => applyLayoutPatch({ margin_mm: v }),
          (v) => String(v),
        )}
        {renderLayoutSlider(
          t("cvPage.layoutSectionGap"),
          layoutDraft.section_gap_pt,
          CV_LAYOUT_LIMITS.section_gap_pt,
          (v) => applyLayoutPatch({ section_gap_pt: v }),
          (v) => String(v),
        )}
        {renderLayoutSlider(
          t("cvPage.layoutEntryGap"),
          layoutDraft.entry_gap_pt,
          CV_LAYOUT_LIMITS.entry_gap_pt,
          (v) => applyLayoutPatch({ entry_gap_pt: v }),
          (v) => String(v),
        )}
        <Box>
          <Text size="sm" fw={500} mb="xs">
            {t("cvPage.layoutHeaderAlign")}
          </Text>
          <SegmentedControl
            fullWidth
            value={layoutDraft.header_align}
            onChange={(v) =>
              applyLayoutPatch({ header_align: v as CvLayout["header_align"] })
            }
            data={[
              { value: "start", label: t("cvPage.layoutHeaderStart") },
              { value: "center", label: t("cvPage.layoutHeaderCenter") },
            ]}
          />
        </Box>
        <Box>
          <Text size="sm" fw={500} mb="xs">
            {t("cvPage.layoutPaper")}
          </Text>
          <SegmentedControl
            fullWidth
            value={layoutDraft.paper}
            onChange={(v) =>
              applyLayoutPatch({ paper: v as CvLayout["paper"] })
            }
            data={[
              { value: "a4", label: t("cvPage.layoutPaperA4") },
              { value: "us-letter", label: t("cvPage.layoutPaperLetter") },
            ]}
          />
        </Box>
      </Stack>
    </Paper>
  );

  const renderPreview = () => (
    <Paper
      p="lg"
      radius="lg"
      style={{
        backgroundColor: "var(--ocos-paper)",
        position: "sticky",
        top: "20px",
        alignSelf: "flex-start",
      }}
    >
      <Group justify="space-between" mb="md" wrap="wrap" gap="xs">
        <Title order={2} style={{ fontSize: "20px" }}>
          {t("cvPage.preview")}
        </Title>
        <Group gap="xs">
          {layoutSaving && (
            <Text size="xs" c="var(--ocos-text-muted)">
              {t("cvPage.layoutSaving")}
            </Text>
          )}
          {previewLoading && (
            <Loader size="xs" color="var(--ocos-saffron-ink)" aria-hidden />
          )}
        </Group>
      </Group>

      {previewError !== null && (
        <Alert
          role="alert"
          radius="md"
          mb="md"
          style={{
            backgroundColor: "var(--ocos-coral-tint)",
            color: "var(--ocos-coral-tint-text)",
          }}
        >
          {t("cvPage.previewError")}
          {previewError && (
            <Text
              size="xs"
              mt="xs"
              ff="monospace"
              style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
            >
              {previewError}
            </Text>
          )}
        </Alert>
      )}

      {previewPages.length === 0 && !previewLoading && previewError === null ? (
        <Text size="sm" c="var(--ocos-text-muted)">
          {t("cvPage.previewLoading")}
        </Text>
      ) : (
        <Stack
          gap="md"
          style={{
            backgroundColor: "var(--ocos-cream)",
            padding: "16px",
            borderRadius: "var(--ocos-radius-card)",
          }}
        >
          {previewPages.map((svg, pageIndex) => (
            <Box
              key={`${svg.length}-${svg.slice(0, 48)}-${svg.slice(-24)}`}
              style={{
                backgroundColor: "var(--ocos-paper)",
                border: "1px solid var(--ocos-sand)",
                borderRadius: "4px",
                overflow: "hidden",
              }}
            >
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
                alt={t("cvPage.previewPage", { page: pageIndex + 1 })}
                style={{ width: "100%", display: "block", height: "auto" }}
              />
            </Box>
          ))}
        </Stack>
      )}
    </Paper>
  );

  const detailView = selectedId && (
    <Stack gap="xl" inert={versionBusy}>
      <Button variant="outline" disabled={versionBusy} onClick={backToList}>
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
              <Group gap="sm">
                <Button
                  variant="outline"
                  disabled={versionBusy || layoutSaving}
                  onClick={() => {
                    renameForm.setValues({ name: selectedCv.name });
                    renameForm.clearErrors();
                    setVersionError(false);
                    setVersionModal("rename");
                  }}
                >
                  {t("cvPage.rename")}
                </Button>
                <Button
                  variant="outline"
                  disabled={versionBusy || layoutSaving}
                  onClick={() => void duplicateCv()}
                >
                  {t("cvPage.duplicate")}
                </Button>
                <Button
                  variant="outline"
                  color="red"
                  disabled={versionBusy || layoutSaving}
                  onClick={() => {
                    setVersionError(false);
                    setVersionModal("delete");
                  }}
                >
                  {t("cvPage.delete")}
                </Button>
                <Button loading={exporting} onClick={() => void handleExport()}>
                  {t("cvPage.exportPdf")}
                </Button>
              </Group>
            </Group>

            <Switch
              checked={selectedCv.preserve_diacritics}
              onChange={(e) => void togglePreserve(e.currentTarget.checked)}
              label={t("cvPage.preserveDiacritics")}
              description={t("cvPage.preserveDiacriticsHint")}
            />

            <div className="ocos-split">
              <div className="ocos-split__main">
                <Stack gap="lg">
                  {onOpenFact && selectedId ? (
                    <ClaimsPanel
                      cvId={selectedId}
                      onPreviewRefresh={() => void fetchPreview(selectedId)}
                      onOpenFact={onOpenFact}
                    />
                  ) : null}
                  {renderLayoutPanel()}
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
                                          onClick={() =>
                                            void toggleHidden(item)
                                          }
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
                                          onClick={() =>
                                            openOverride(item, data)
                                          }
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
              </div>
              <div className="ocos-split__side">{renderPreview()}</div>
            </div>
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
        opened={versionModal !== null}
        onClose={() => {
          if (!versionBusy) setVersionModal(null);
        }}
        closeOnClickOutside={!versionBusy}
        closeOnEscape={!versionBusy}
        withCloseButton={!versionBusy}
        title={t(versionModal === "delete" ? "cvPage.delete" : "cvPage.rename")}
        radius="lg"
        styles={modalSurface}
      >
        <form
          onSubmit={(event) => {
            if (versionModal === "rename") {
              void renameCv(event);
            } else {
              event.preventDefault();
              void deleteCv();
            }
          }}
        >
          <Stack gap="md">
            {versionError && (
              <Alert role="alert" color="red" radius="md">
                {t("cvPage.saveError")}
              </Alert>
            )}
            {versionModal === "rename" ? (
              <TextInput
                label={t("cvPage.cvName")}
                required
                dir="auto"
                disabled={versionBusy}
                {...renameForm.getInputProps("name")}
              />
            ) : (
              <Text>
                {t("cvPage.deleteConfirm", { name: selectedCv?.name })}
              </Text>
            )}
            <Group justify="flex-end" gap="sm">
              <Button
                type="button"
                variant="outline"
                disabled={versionBusy}
                onClick={() => setVersionModal(null)}
              >
                {t("cvPage.cancel")}
              </Button>
              <Button
                type="submit"
                color={versionModal === "delete" ? "red" : undefined}
                loading={versionBusy}
                disabled={layoutSaving}
              >
                {t(versionModal === "delete" ? "cvPage.delete" : "cvPage.save")}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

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
