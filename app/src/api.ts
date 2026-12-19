import { invoke } from "@tauri-apps/api/core";

// Hand-written mirrors of the Rust command payloads and career-core models.
// This file is the frontend <-> backend contract (app/src-tauri/src/lib.rs).

export interface AppInfo {
  version: string;
  db_path: string;
  schema_version: number;
}

/** Columns every stored row has. */
export type FactStatus = "draft" | "verified";

export interface Row {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Draft/verified columns on knowledge-base fact tables (W1). */
export interface KbFactMeta {
  status?: FactStatus;
  source?: string;
  source_detail?: string | null;
  revision?: number;
}

export interface NewPosition {
  title: string;
  organization?: string | null;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  description?: string | null;
  lang?: string | null;
}
export interface NewSkill {
  name: string;
  category?: string | null;
  level?: string | null;
}
export interface NewAchievement {
  text: string;
  metric?: string | null;
  position_id?: string | null;
  project_id?: string | null;
}
export interface NewEducation {
  institution: string;
  degree?: string | null;
  field?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  description?: string | null;
  lang?: string | null;
}
export interface NewLanguage {
  name: string;
  proficiency?: string | null;
}
export interface NewProject {
  name: string;
  description?: string | null;
  url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  position_id?: string | null;
}
export interface NewCertificate {
  name: string;
  issuer?: string | null;
  issued_on?: string | null;
  expires_on?: string | null;
  credential_url?: string | null;
}
export interface NewContact {
  kind: string; // email | phone | linkedin | website | github | other
  value: string;
  label?: string | null;
}
export interface NewApplication {
  company: string;
  role?: string | null;
  url?: string | null;
  status: ApplicationStatus;
  applied_on?: string | null;
  next_action?: string | null;
  next_action_on?: string | null;
  notes?: string | null;
  cv_version_id?: string | null;
}
export type ApplicationStatus =
  "saved" | "applied" | "interview" | "offer" | "rejected" | "withdrawn";

export interface NewProfile {
  full_name?: string | null;
  headline?: string | null;
  summary?: string | null;
  location?: string | null;
  lang?: string | null;
}

/** Stored rows: input fields (optional ones come back as string or null) + Row. */
type Stored<T> = Row & { [K in keyof T]-?: Exclude<T[K], undefined> };

type StoredKbFact<T> = Stored<T> & KbFactMeta;

export type Skill = StoredKbFact<NewSkill>;
export type Achievement = StoredKbFact<NewAchievement>;
export type Education = StoredKbFact<NewEducation>;
export type Language = StoredKbFact<NewLanguage>;
export type Project = StoredKbFact<NewProject>;
export type Certificate = StoredKbFact<NewCertificate>;
export type Contact = Stored<NewContact>;
export type Profile = Stored<NewProfile>;
export type Position = StoredKbFact<NewPosition>;
export interface Application extends Stored<NewApplication> {
  cv_snapshot_json: string | null;
}

/** Generic knowledge-base entities served by kb_* commands. */
export interface KbEntities {
  positions: [NewPosition, Position];
  skills: [NewSkill, Skill];
  achievements: [NewAchievement, Achievement];
  education: [NewEducation, Education];
  languages: [NewLanguage, Language];
  projects: [NewProject, Project];
  certificates: [NewCertificate, Certificate];
  contacts: [NewContact, Contact];
  applications: [NewApplication, Application];
}
export type KbEntity = keyof KbEntities;

export const kbList = <E extends KbEntity>(entity: E) =>
  invoke<KbEntities[E][1][]>("kb_list", { entity });
export const kbCreate = <E extends KbEntity>(
  entity: E,
  input: KbEntities[E][0],
) => invoke<KbEntities[E][1]>("kb_create", { entity, input });
export const kbUpdate = <E extends KbEntity>(
  entity: E,
  id: string,
  input: KbEntities[E][0],
) => invoke<KbEntities[E][1]>("kb_update", { entity, id, input });
/** Soft delete (tombstone). */
export const kbDelete = (entity: KbEntity, id: string) =>
  invoke<void>("kb_delete", { entity, id });

export interface PositionSkillLink {
  position_id: string;
  skill_id: string;
}
/** All position→skill links (soft-deleted rows excluded). */
export const positionSkillLinks = () =>
  invoke<PositionSkillLink[]>("position_skill_links");
/** Replace a position's skills with exactly this set. */
export const setPositionSkills = (positionId: string, skillIds: string[]) =>
  invoke<void>("set_position_skills", { positionId, skillIds });
export const linkPositionSkill = (positionId: string, skillId: string) =>
  invoke<void>("link_position_skill", { positionId, skillId });

export const getProfile = () => invoke<Profile | null>("profile_get");
export const upsertProfile = (input: NewProfile) =>
  invoke<Profile>("profile_upsert", { input });

// ---- CVs ----
export type CvFactType =
  | "positions"
  | "education"
  | "skills"
  | "languages"
  | "projects"
  | "certificates"
  | "achievements";

/** Page layout knobs for one CV. All optional on the wire; missing = default. */
export interface CvLayout {
  font_size_pt: number; // body text, 9–12
  line_height: number; // multiple of font size, 1.1–1.6
  margin_mm: number; // page margin all sides, 10–25
  section_gap_pt: number; // space before each section heading, 6–24
  entry_gap_pt: number; // space between entries in a section, 2–14
  header_align: "start" | "center";
  paper: "a4" | "us-letter";
}
export const DEFAULT_CV_LAYOUT: CvLayout = {
  font_size_pt: 10.5,
  line_height: 1.35,
  margin_mm: 18,
  section_gap_pt: 12,
  entry_gap_pt: 7,
  header_align: "start",
  paper: "a4",
};
export const CV_LAYOUT_LIMITS = {
  font_size_pt: { min: 9, max: 12, step: 0.5 },
  line_height: { min: 1.1, max: 1.6, step: 0.05 },
  margin_mm: { min: 10, max: 25, step: 1 },
  section_gap_pt: { min: 6, max: 24, step: 1 },
  entry_gap_pt: { min: 2, max: 14, step: 1 },
} as const;

export interface NewCvVersion {
  name: string;
  language: "ar" | "en";
  template_id?: string | null;
  section_order?: CvFactType[] | null;
  preserve_diacritics?: boolean | null;
  /** Omit or null to keep the stored layout. */
  layout?: Partial<CvLayout> | null;
}
export interface CvVersion extends Row {
  name: string;
  language: string;
  template_id: string;
  section_order: string; // JSON array text
  preserve_diacritics: boolean;
  layout_json: string; // JSON object text, may be "{}" (= all defaults)
}
export interface CvItem extends Row {
  cv_id: string;
  fact_type: CvFactType;
  fact_id: string;
  overrides_json: string | null;
  hidden: boolean;
  sort_order: number;
}
export interface ResolvedCvItem {
  fact_type: CvFactType;
  fact_id: string;
  sort_order: number;
  data: Record<string, unknown>; // fact fields with overrides applied
}
export interface ResolvedCv {
  cv_id: string;
  name: string;
  language: string;
  template_id: string;
  section_order: CvFactType[];
  preserve_diacritics: boolean;
  items: ResolvedCvItem[];
}

export const cvList = () => invoke<CvVersion[]>("cv_list");
export const cvCreate = (input: NewCvVersion) =>
  invoke<CvVersion>("cv_create", { input });
export const cvDuplicate = (id: string, name: string) =>
  invoke<CvVersion>("cv_duplicate", { id, name });
export const cvUpdate = (id: string, input: NewCvVersion) =>
  invoke<CvVersion>("cv_update", { id, input });
export const cvDelete = (id: string) => invoke<void>("cv_delete", { id });
export const cvItems = (cvId: string) => invoke<CvItem[]>("cv_items", { cvId });
export const cvItemAdd = (
  cvId: string,
  factType: CvFactType,
  factId: string,
  sortOrder: number,
) => invoke<CvItem>("cv_item_add", { cvId, factType, factId, sortOrder });
export const cvItemUpdate = (
  id: string,
  input: { hidden?: boolean; sort_order?: number },
) => invoke<CvItem>("cv_item_update", { id, input });
/** Per-CV text override of fact fields, e.g. {"description": "..."}; null field = clear. */
export const cvItemSetOverride = (
  id: string,
  overrides: Record<string, unknown>,
) => invoke<void>("cv_item_set_override", { id, overrides });
export const cvItemDelete = (id: string) =>
  invoke<void>("cv_item_delete", { id });
export const cvResolve = (cvId: string) =>
  invoke<ResolvedCv>("cv_resolve", { cvId });
/** Opens a native save dialog; resolves to the saved path, or null if cancelled. */
export interface CvTemplate {
  /** Built-ins: "ats", "modern"; user files: "user:<file stem>". */
  id: string;
  name: string;
  description: string;
  languages: string[];
  builtin: boolean;
}
export interface TemplateList {
  templates: CvTemplate[];
  /** User template files that could not be read. */
  problems: { file: string; error: string }[];
  /** Folder scanned for user `.typ` templates. */
  folder: string;
}
export const templateList = () => invoke<TemplateList>("template_list");
/** Renders the CV exactly as the PDF will look: one SVG document string per page. */
export const cvPreview = (cvId: string) =>
  invoke<string[]>("cv_preview", { cvId });
export const cvExportPdf = (cvId: string) =>
  invoke<string | null>("cv_export_pdf", { cvId });
/** Freezes the resolved CV into the application (cv_snapshot_json). */
export const applicationSnapshot = (applicationId: string, cvId: string) =>
  invoke<void>("application_snapshot", { applicationId, cvId });

// ---- Backup ----
export interface ImportReport {
  counts: Record<string, number>;
}
/** Save dialog -> writes full JSON backup. Resolves to path or null if cancelled. */
export const backupExport = () => invoke<string | null>("backup_export");
/** Open dialog -> REPLACES all data with the backup. Confirm with the user first. */
export const backupImport = () => invoke<ImportReport | null>("backup_import");

export interface ArchiveImportReport extends ImportReport {
  templates: number;
}
export const backupArchiveExport = () =>
  invoke<string | null>("backup_archive_export");
export const backupArchiveImport = () =>
  invoke<ArchiveImportReport | null>("backup_archive_import");

export const appInfo = () => invoke<AppInfo>("app_info");

// ---- Inbox (draft facts; W1) ----
export type InboxKind =
  | "position"
  | "achievement"
  | "skill"
  | "project"
  | "education"
  | "certificate"
  | "language";

export interface InboxItem {
  kind: InboxKind;
  id: string;
  title: string;
  detail: string | null;
  source: string;
  source_detail: string | null;
  created_at: string;
}

export const inboxList = () => invoke<InboxItem[]>("inbox_list");
export const inboxApprove = (kind: InboxKind, id: string) =>
  invoke<void>("inbox_approve", { kind, id });
export const inboxReject = (kind: InboxKind, id: string) =>
  invoke<void>("inbox_reject", { kind, id });

// ---- CV claims (W2) ----
export type CvClaimStatus = "pending" | "accepted" | "rejected";

export interface CvClaimEvidence {
  kind: string;
  id: string;
  title: string;
}

export interface CvClaimChecks {
  ok: boolean;
  unsupported: string[];
  evidence_ok: boolean;
}

export interface CvClaim {
  id: string;
  item_kind: string;
  item_id: string;
  item_title: string;
  text: string;
  evidence: CvClaimEvidence[];
  status: CvClaimStatus;
  checks: CvClaimChecks;
}

export const cvClaimsList = (cvId: string) =>
  invoke<CvClaim[]>("cv_claims_list", { cvId });
export const cvClaimDecide = (
  claimId: string,
  accept: boolean,
  editedText?: string | null,
) => invoke<CvClaim>("cv_claim_decide", { claimId, accept, editedText });

// ---- AI assistant (provider settings; slice 1) ----
export type AiProviderId =
  "openai" | "anthropic" | "gemini" | "local" | "custom";

export interface AiProviderInfo {
  id: AiProviderId;
  name: string;
  needs_key: boolean;
  default_base_url: string;
}

export interface AiSettings {
  provider: AiProviderId | null;
  model: string | null;
  base_url: string | null;
  keys: Record<AiProviderId, boolean>;
}

export interface AiSettingsInput {
  provider: AiProviderId;
  model: string;
  base_url: string | null;
}

export interface AiModel {
  id: string;
  label: string;
}

export interface AiTestResult {
  ok: boolean;
  latency_ms: number;
  model: string;
  message: string | null;
}

export const aiProviders = () => invoke<AiProviderInfo[]>("ai_providers");
export const aiSettingsGet = () => invoke<AiSettings>("ai_settings_get");
export const aiSettingsSave = (input: AiSettingsInput) =>
  invoke<AiSettings>("ai_settings_save", { input });
export const aiKeySet = (provider: AiProviderId, key: string) =>
  invoke<void>("ai_key_set", { provider, key });
export const aiKeyClear = (provider: AiProviderId) =>
  invoke<void>("ai_key_clear", { provider });
/** Lists models for `provider` (default: the saved one) with its stored key; `baseUrl` applies to "local" and "custom". */
export const aiModels = (provider?: AiProviderId, baseUrl?: string | null) =>
  invoke<AiModel[]>("ai_models", { provider, baseUrl });
export const aiTest = () => invoke<AiTestResult>("ai_test");

export type ContextMode = "none" | "profile" | "all";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ContextPreview {
  text: string;
  facts: number;
  chars: number;
}

export interface ChatReply {
  reply: string;
  model: string;
  host: string;
}

export const aiContextPreview = (mode: ContextMode) =>
  invoke<ContextPreview>("ai_context_preview", { mode });
export const aiChat = (messages: ChatMessage[], context: ContextMode) =>
  invoke<ChatReply>("ai_chat", { messages, context });

// ---- Agent assistant (tool loop; ADR 0004) ----
export type AgentStatus = "done" | "needs_confirmation" | "error";

export interface AgentUsage {
  rounds: number;
  calls: number;
  input_tokens: number | null;
  output_tokens: number | null;
}

export type UiAction =
  | {
      type: "open_page";
      page:
        | "cvs"
        | "applications"
        | "knowledge"
        | "experience"
        | "settings"
        | "assistant"
        | "inbox";
    }
  | { type: "preview_cv"; cv_id: string };

export type AgentStep =
  | { kind: "text"; text: string }
  | { kind: "block"; block: Record<string, unknown>; source_tool: string }
  | {
      kind: "tool";
      call_id: string;
      tool: string;
      label: string;
      args_summary: string;
      status: "ok" | "denied" | "error";
      result_summary: string;
      action_id: string | null;
      ui_action: UiAction | null;
      sent_to_provider?: boolean;
      /** Set after a successful `remember` tool; used for memory_delete undo in chat. */
      memory_id?: string | null;
    };

export interface PendingCall {
  call_id: string;
  tool: string;
  label: string;
  risk: "write" | "destructive";
  summary: string;
  changes: {
    field: string;
    before: string | null;
    after: string | null;
  }[];
}

export interface AgentTurn {
  session_id: string;
  /** false when the provider/endpoint cannot use tools: the turn was plain chat. */
  tools_available?: boolean;
  status: AgentStatus;
  steps: AgentStep[];
  pending: PendingCall[];
  reply: string | null;
  error: string | null;
  usage: AgentUsage;
  model: string;
  host: string;
  /** Human-readable summary of career data sent to the provider this turn. */
  data_shared?: string[];
}

export interface AgentDecision {
  call_id: string;
  approve: boolean;
}

export interface AgentAction {
  id: string;
  at: string;
  tool: string;
  label: string;
  summary: string;
  source: string;
  undoable: boolean;
  undone: boolean;
}

export interface AgentUndoResult {
  ok: boolean;
  message: string;
}

export const agentSend = (
  sessionId: string | null,
  message: string,
  context: ContextMode,
  playbook?: string | null,
) => invoke<AgentTurn>("agent_send", { sessionId, message, context, playbook });

export const agentDecide = (sessionId: string, decisions: AgentDecision[]) =>
  invoke<AgentTurn>("agent_decide", { sessionId, decisions });

export const agentCancel = (sessionId: string) =>
  invoke<void>("agent_cancel", { sessionId });

export const agentActions = (limit: number) =>
  invoke<AgentAction[]>("agent_actions", { limit });

export const agentUndo = (actionId: string) =>
  invoke<AgentUndoResult>("agent_undo", { actionId });

export type MemoryKind = "user_profile" | "agent_note";

export interface MemoryEntry {
  id: string;
  kind: MemoryKind;
  text: string;
  status: "proposed" | "active";
  source: string;
  created_at: string;
  updated_at: string;
}

export const memoryList = () => invoke<MemoryEntry[]>("memory_list");

export const memoryUpdate = (id: string, text: string) =>
  invoke<void>("memory_update", { id, text });

export const memoryDelete = (id: string) =>
  invoke<void>("memory_delete", { id });

export const memoryClear = () => invoke<void>("memory_clear");

export type PlaybookSource = "bundled" | "user" | "proposed";

export interface PlaybookInfo {
  name: string;
  description: string;
  tools: string[];
  source: PlaybookSource;
}

export interface PlaybookProblem {
  file: string;
  error: string;
}

export interface PlaybooksListResult {
  playbooks: PlaybookInfo[];
  problems: PlaybookProblem[];
  folder: string;
}

export const playbooksList = () =>
  invoke<PlaybooksListResult>("playbooks_list");

export const skillApprove = (name: string) =>
  invoke<void>("skill_approve", { name });

export const skillReject = (name: string) =>
  invoke<void>("skill_reject", { name });

// Back-compat wrappers used by the Experience page.
export const listPositions = () => kbList("positions");
export const createPosition = (input: NewPosition) =>
  kbCreate("positions", input);
