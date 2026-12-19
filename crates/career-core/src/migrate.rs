use rusqlite_migration::{Migrations, M};

pub const MIGRATION_SQL: &str = r"
CREATE TABLE profile (
    id TEXT PRIMARY KEY NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    headline TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    lang TEXT CHECK (lang IS NULL OR lang IN ('ar', 'en')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE contacts (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('email', 'phone', 'url', 'linkedin', 'github', 'other')),
    value TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE positions (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    organization TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT,
    description TEXT NOT NULL DEFAULT '',
    lang TEXT CHECK (lang IS NULL OR lang IN ('ar', 'en')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE education (
    id TEXT PRIMARY KEY NOT NULL,
    institution TEXT NOT NULL,
    degree TEXT NOT NULL DEFAULT '',
    field TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    lang TEXT CHECK (lang IS NULL OR lang IN ('ar', 'en')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE skills (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    level TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE languages (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    proficiency TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE projects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '',
    end_date TEXT NOT NULL DEFAULT '',
    position_id TEXT REFERENCES positions(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE certificates (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    issuer TEXT NOT NULL DEFAULT '',
    issued_on TEXT NOT NULL DEFAULT '',
    expires_on TEXT NOT NULL DEFAULT '',
    credential_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE achievements (
    id TEXT PRIMARY KEY NOT NULL,
    text TEXT NOT NULL,
    metric TEXT,
    position_id TEXT REFERENCES positions(id),
    project_id TEXT REFERENCES projects(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE position_skills (
    position_id TEXT NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    PRIMARY KEY (position_id, skill_id)
);

CREATE TABLE project_skills (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    PRIMARY KEY (project_id, skill_id)
);

CREATE TABLE cv_versions (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    language TEXT NOT NULL CHECK (language IN ('ar', 'en')),
    template_id TEXT NOT NULL DEFAULT '',
    section_order TEXT NOT NULL DEFAULT '[]',
    preserve_diacritics INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE cv_items (
    id TEXT PRIMARY KEY NOT NULL,
    cv_id TEXT NOT NULL REFERENCES cv_versions(id) ON DELETE CASCADE,
    fact_type TEXT NOT NULL,
    fact_id TEXT NOT NULL,
    overrides_json TEXT,
    hidden INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    UNIQUE(cv_id, fact_type, fact_id)
);

CREATE TABLE applications (
    id TEXT PRIMARY KEY NOT NULL,
    company TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn')),
    applied_on TEXT NOT NULL DEFAULT '',
    next_action TEXT NOT NULL DEFAULT '',
    next_action_on TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    cv_version_id TEXT REFERENCES cv_versions(id) ON DELETE SET NULL,
    cv_snapshot_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);
";

pub fn migrations() -> Migrations<'static> {
    Migrations::new(vec![
        M::up(MIGRATION_SQL),
        // v2: per-CV page layout knobs (font size, spacing, margins…), JSON object.
        M::up("ALTER TABLE cv_versions ADD COLUMN layout_json TEXT NOT NULL DEFAULT '{}';"),
        M::up("ALTER TABLE applications ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TABLE agent_actions (id TEXT PRIMARY KEY NOT NULL, at TEXT NOT NULL, tool TEXT NOT NULL, label TEXT NOT NULL, summary TEXT NOT NULL, args_json TEXT NOT NULL, result_json TEXT NOT NULL, undo_json TEXT, source TEXT NOT NULL, undone_at TEXT);"),
    ])
}
