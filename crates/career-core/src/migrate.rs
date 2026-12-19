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
        M::up(r"ALTER TABLE positions ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE positions ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE positions ADD COLUMN source_detail TEXT;
ALTER TABLE positions ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER positions_revision AFTER UPDATE ON positions WHEN NEW.revision = OLD.revision BEGIN UPDATE positions SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE achievements ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE achievements ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE achievements ADD COLUMN source_detail TEXT;
ALTER TABLE achievements ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER achievements_revision AFTER UPDATE ON achievements WHEN NEW.revision = OLD.revision BEGIN UPDATE achievements SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE skills ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE skills ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE skills ADD COLUMN source_detail TEXT;
ALTER TABLE skills ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER skills_revision AFTER UPDATE ON skills WHEN NEW.revision = OLD.revision BEGIN UPDATE skills SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE projects ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE projects ADD COLUMN source_detail TEXT;
ALTER TABLE projects ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER projects_revision AFTER UPDATE ON projects WHEN NEW.revision = OLD.revision BEGIN UPDATE projects SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE education ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE education ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE education ADD COLUMN source_detail TEXT;
ALTER TABLE education ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER education_revision AFTER UPDATE ON education WHEN NEW.revision = OLD.revision BEGIN UPDATE education SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE certificates ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE certificates ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE certificates ADD COLUMN source_detail TEXT;
ALTER TABLE certificates ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER certificates_revision AFTER UPDATE ON certificates WHEN NEW.revision = OLD.revision BEGIN UPDATE certificates SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE languages ADD COLUMN status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('draft','verified'));
ALTER TABLE languages ADD COLUMN source TEXT NOT NULL DEFAULT 'user';
ALTER TABLE languages ADD COLUMN source_detail TEXT;
ALTER TABLE languages ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER languages_revision AFTER UPDATE ON languages WHEN NEW.revision = OLD.revision BEGIN UPDATE languages SET revision=OLD.revision+1 WHERE id=NEW.id; END;
ALTER TABLE cv_versions ADD COLUMN origin TEXT NOT NULL DEFAULT 'user';
ALTER TABLE cv_versions ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER cv_revision AFTER UPDATE ON cv_versions WHEN NEW.revision=OLD.revision BEGIN UPDATE cv_versions SET revision=OLD.revision+1 WHERE id=NEW.id; END;
CREATE TRIGGER cv_items_insert AFTER INSERT ON cv_items BEGIN UPDATE cv_versions SET revision=revision+1 WHERE id=NEW.cv_id; END;
CREATE TRIGGER cv_items_update AFTER UPDATE ON cv_items BEGIN UPDATE cv_versions SET revision=revision+1 WHERE id=NEW.cv_id; END;
CREATE TRIGGER cv_items_delete AFTER DELETE ON cv_items BEGIN UPDATE cv_versions SET revision=revision+1 WHERE id=OLD.cv_id; END;
CREATE TABLE cv_claims(id TEXT PRIMARY KEY NOT NULL, cv_id TEXT NOT NULL REFERENCES cv_versions(id) ON DELETE CASCADE, item_kind TEXT NOT NULL, item_id TEXT NOT NULL, text TEXT NOT NULL, evidence_json TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected')), checks_json TEXT NOT NULL, created_at TEXT NOT NULL, decided_at TEXT);
CREATE TRIGGER claim_update AFTER UPDATE ON cv_claims BEGIN UPDATE cv_versions SET revision=revision+1 WHERE id=NEW.cv_id; END;"),
        M::up("CREATE TABLE assistant_memory(id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('user_profile','agent_note')), text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 500), status TEXT NOT NULL CHECK(status IN ('proposed','active')), source TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);"),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn memory_is_one_upgrade_from_v4_and_idempotent() {
        let mut conn = rusqlite::Connection::open_in_memory().unwrap();
        migrations().to_version(&mut conn, 4).unwrap();
        conn.execute("INSERT INTO applications(id,company,status,created_at,updated_at) VALUES('old','Acme','saved','now','now')",[]).unwrap();
        migrations().to_latest(&mut conn).unwrap();
        migrations().to_latest(&mut conn).unwrap();
        assert_eq!(
            conn.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            5
        );
        assert_eq!(
            conn.query_row("SELECT company FROM applications WHERE id='old'", [], |r| r
                .get::<_, String>(0))
                .unwrap(),
            "Acme"
        );
        assert_eq!(
            conn.query_row("SELECT count(*) FROM assistant_memory", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
    #[test]
    fn one_upgrade_from_v3_preserves_rows_and_defaults_all_fact_kinds() {
        let mut conn = rusqlite::Connection::open_in_memory().unwrap();
        migrations().to_version(&mut conn, 3).unwrap();
        for (table, field) in [
            ("positions", "title"),
            ("achievements", "text"),
            ("skills", "name"),
            ("projects", "name"),
            ("education", "institution"),
            ("certificates", "name"),
            ("languages", "name"),
        ] {
            conn.execute(&format!("INSERT INTO {table}(id,{field},created_at,updated_at) VALUES('existing','Recorded fact','now','now')"),[]).unwrap();
        }
        migrations().to_latest(&mut conn).unwrap();
        migrations().to_latest(&mut conn).unwrap();
        assert_eq!(
            conn.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            5
        );
        for table in [
            "positions",
            "achievements",
            "skills",
            "projects",
            "education",
            "certificates",
            "languages",
        ] {
            let (status,source,detail,revision):(String,String,Option<String>,i64)=conn.query_row(&format!("SELECT status,source,source_detail,revision FROM {table} WHERE id='existing'"),[],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).unwrap();
            assert_eq!(
                (status.as_str(), source.as_str(), detail, revision),
                ("verified", "user", None, 1)
            );
            conn.execute(
                &format!("UPDATE {table} SET updated_at='later' WHERE id='existing'"),
                [],
            )
            .unwrap();
            assert_eq!(
                conn.query_row(
                    &format!("SELECT revision FROM {table} WHERE id='existing'"),
                    [],
                    |r| r.get::<_, i64>(0)
                )
                .unwrap(),
                2
            );
        }
        assert_eq!(
            conn.query_row("SELECT count(*) FROM cv_claims", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
}
