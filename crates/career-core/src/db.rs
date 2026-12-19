use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};

use crate::error::{Error, Result};
use crate::facts::{fact_exists, json_merge, load_fact_json};
use crate::migrate::migrations;
use crate::models::{
    Achievement, Application, Certificate, Contact, CvItem, CvVersion, Education, Language,
    NewAchievement, NewApplication, NewCertificate, NewContact, NewCvVersion, NewEducation,
    NewLanguage, NewPosition, NewProfile, NewProject, NewSkill, Position, Profile, Project,
    ResolvedCv, ResolvedCvItem, Skill, UpdateCvItem,
};
use crate::rows::{
    row_achievement, row_application, row_certificate, row_contact, row_cv_item, row_cv_version,
    row_education, row_language, row_position, row_profile, row_project, row_skill,
};
use crate::util::{new_id, now_rfc3339_utc};

pub struct Db {
    pub(crate) conn: Connection,
}

fn apply_pragmas(conn: &Connection, file_backed: bool) -> Result<()> {
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    if file_backed {
        conn.execute_batch("PRAGMA journal_mode = WAL;")?;
    }
    Ok(())
}

fn run_migrations(conn: &mut Connection) -> Result<()> {
    migrations().to_latest(conn)?;
    Ok(())
}

/// Layout must be a JSON object (renderer fills defaults and clamps values).
fn layout_to_json(layout: Option<&serde_json::Value>) -> Result<String> {
    match layout {
        None | Some(serde_json::Value::Null) => Ok("{}".to_string()),
        Some(v @ serde_json::Value::Object(_)) => Ok(serde_json::to_string(v)?),
        Some(_) => Err(Error::InvalidInput("layout must be a JSON object".into())),
    }
}

/// Section order for a new CV when the caller gives none.
pub const DEFAULT_SECTION_ORDER: &str =
    r#"["positions","achievements","projects","education","skills","certificates","languages"]"#;

pub fn open_in_memory() -> Result<Db> {
    let mut conn = Connection::open_in_memory()?;
    apply_pragmas(&conn, false)?;
    run_migrations(&mut conn)?;
    Ok(Db { conn })
}

pub fn open(path: &Path) -> Result<Db> {
    let mut conn = Connection::open(path)?;
    apply_pragmas(&conn, true)?;
    run_migrations(&mut conn)?;
    Ok(Db { conn })
}

impl Db {
    pub fn connection(&self) -> &Connection {
        &self.conn
    }

    // --- Profile (single row) ---

    pub fn get_profile(&self) -> Result<Option<Profile>> {
        self.conn
            .query_row(
                "SELECT * FROM profile WHERE deleted_at IS NULL LIMIT 1",
                [],
                row_profile,
            )
            .optional()
            .map_err(Into::into)
    }

    pub fn upsert_profile(&self, input: &NewProfile) -> Result<Profile> {
        let now = now_rfc3339_utc();
        if let Some(existing) = self.get_profile()? {
            let n = self.conn.execute(
                "UPDATE profile SET full_name = ?2, headline = ?3, summary = ?4, location = ?5,
                 lang = ?6, updated_at = ?7
                 WHERE id = ?1 AND deleted_at IS NULL",
                params![
                    existing.id,
                    input.full_name.as_deref().unwrap_or(""),
                    input.headline.as_deref().unwrap_or(""),
                    input.summary.as_deref().unwrap_or(""),
                    input.location.as_deref().unwrap_or(""),
                    input.lang,
                    now,
                ],
            )?;
            if n == 0 {
                return Err(Error::NotFound {
                    entity: "profile",
                    id: existing.id,
                });
            }
            self.conn
                .query_row(
                    "SELECT * FROM profile WHERE id = ?1",
                    params![existing.id],
                    row_profile,
                )
                .map_err(Into::into)
        } else {
            let id = new_id();
            self.conn.execute(
                "INSERT INTO profile (id, full_name, headline, summary, location, lang, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    id,
                    input.full_name.as_deref().unwrap_or(""),
                    input.headline.as_deref().unwrap_or(""),
                    input.summary.as_deref().unwrap_or(""),
                    input.location.as_deref().unwrap_or(""),
                    input.lang,
                    now,
                    now,
                ],
            )?;
            self.conn
                .query_row(
                    "SELECT * FROM profile WHERE id = ?1",
                    params![id],
                    row_profile,
                )
                .map_err(Into::into)
        }
    }

    // --- Contacts ---

    pub fn create_contact(&self, input: &NewContact) -> Result<Contact> {
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO contacts (id, kind, value, label, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                id,
                input.kind,
                input.value,
                input.label.as_deref().unwrap_or(""),
                now,
                now,
            ],
        )?;
        self.get_contact(&id)
    }

    pub fn get_contact(&self, id: &str) -> Result<Contact> {
        self.conn
            .query_row(
                "SELECT * FROM contacts WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_contact,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "contacts",
                id: id.to_string(),
            })
    }

    pub fn update_contact(&self, id: &str, input: &NewContact) -> Result<Contact> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE contacts SET kind = ?2, value = ?3, label = ?4, updated_at = ?5
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.kind,
                input.value,
                input.label.as_deref().unwrap_or(""),
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "contacts",
                id: id.to_string(),
            });
        }
        self.get_contact(id)
    }

    pub fn soft_delete_contact(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE contacts SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "contacts",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_contacts(&self) -> Result<Vec<Contact>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM contacts WHERE deleted_at IS NULL ORDER BY kind ASC, value ASC",
        )?;
        let rows = stmt.query_map([], row_contact)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- Education ---

    pub fn create_education(&self, input: &NewEducation) -> Result<Education> {
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO education (id, institution, degree, field, start_date, end_date, description, lang, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                id,
                input.institution,
                input.degree.as_deref().unwrap_or(""),
                input.field.as_deref().unwrap_or(""),
                input.start_date.as_deref().unwrap_or(""),
                input.end_date.as_deref().unwrap_or(""),
                input.description.as_deref().unwrap_or(""),
                input.lang,
                now,
                now,
            ],
        )?;
        self.get_education(&id)
    }

    pub fn get_education(&self, id: &str) -> Result<Education> {
        self.conn
            .query_row(
                "SELECT * FROM education WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_education,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "education",
                id: id.to_string(),
            })
    }

    pub fn update_education(&self, id: &str, input: &NewEducation) -> Result<Education> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE education SET institution = ?2, degree = ?3, field = ?4, start_date = ?5,
             end_date = ?6, description = ?7, lang = ?8, updated_at = ?9
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.institution,
                input.degree.as_deref().unwrap_or(""),
                input.field.as_deref().unwrap_or(""),
                input.start_date.as_deref().unwrap_or(""),
                input.end_date.as_deref().unwrap_or(""),
                input.description.as_deref().unwrap_or(""),
                input.lang,
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "education",
                id: id.to_string(),
            });
        }
        self.get_education(id)
    }

    pub fn soft_delete_education(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE education SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "education",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_education(&self) -> Result<Vec<Education>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM education WHERE deleted_at IS NULL ORDER BY start_date DESC, institution ASC",
        )?;
        let rows = stmt.query_map([], row_education)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- Languages ---

    pub fn create_language(&self, input: &NewLanguage) -> Result<Language> {
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO languages (id, name, proficiency, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                id,
                input.name,
                input.proficiency.as_deref().unwrap_or(""),
                now,
                now,
            ],
        )?;
        self.get_language(&id)
    }

    pub fn get_language(&self, id: &str) -> Result<Language> {
        self.conn
            .query_row(
                "SELECT * FROM languages WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_language,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "languages",
                id: id.to_string(),
            })
    }

    pub fn update_language(&self, id: &str, input: &NewLanguage) -> Result<Language> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE languages SET name = ?2, proficiency = ?3, updated_at = ?4
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.name,
                input.proficiency.as_deref().unwrap_or(""),
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "languages",
                id: id.to_string(),
            });
        }
        self.get_language(id)
    }

    pub fn soft_delete_language(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE languages SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "languages",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_languages(&self) -> Result<Vec<Language>> {
        let mut stmt = self
            .conn
            .prepare("SELECT * FROM languages WHERE deleted_at IS NULL ORDER BY name ASC")?;
        let rows = stmt.query_map([], row_language)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- Projects ---

    pub fn create_project(&self, input: &NewProject) -> Result<Project> {
        if let Some(pid) = &input.position_id {
            self.get_position(pid)?;
        }
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO projects (id, name, description, url, start_date, end_date, position_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                id,
                input.name,
                input.description.as_deref().unwrap_or(""),
                input.url.as_deref().unwrap_or(""),
                input.start_date.as_deref().unwrap_or(""),
                input.end_date.as_deref().unwrap_or(""),
                input.position_id,
                now,
                now,
            ],
        )?;
        self.get_project(&id)
    }

    pub fn get_project(&self, id: &str) -> Result<Project> {
        self.conn
            .query_row(
                "SELECT * FROM projects WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_project,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "projects",
                id: id.to_string(),
            })
    }

    pub fn update_project(&self, id: &str, input: &NewProject) -> Result<Project> {
        if let Some(pid) = &input.position_id {
            self.get_position(pid)?;
        }
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE projects SET name = ?2, description = ?3, url = ?4, start_date = ?5,
             end_date = ?6, position_id = ?7, updated_at = ?8
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.name,
                input.description.as_deref().unwrap_or(""),
                input.url.as_deref().unwrap_or(""),
                input.start_date.as_deref().unwrap_or(""),
                input.end_date.as_deref().unwrap_or(""),
                input.position_id,
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "projects",
                id: id.to_string(),
            });
        }
        self.get_project(id)
    }

    pub fn soft_delete_project(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE projects SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "projects",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_projects(&self) -> Result<Vec<Project>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM projects WHERE deleted_at IS NULL ORDER BY start_date DESC, name ASC",
        )?;
        let rows = stmt.query_map([], row_project)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- Certificates ---

    pub fn create_certificate(&self, input: &NewCertificate) -> Result<Certificate> {
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO certificates (id, name, issuer, issued_on, expires_on, credential_url, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                id,
                input.name,
                input.issuer.as_deref().unwrap_or(""),
                input.issued_on.as_deref().unwrap_or(""),
                input.expires_on.as_deref().unwrap_or(""),
                input.credential_url.as_deref().unwrap_or(""),
                now,
                now,
            ],
        )?;
        self.get_certificate(&id)
    }

    pub fn get_certificate(&self, id: &str) -> Result<Certificate> {
        self.conn
            .query_row(
                "SELECT * FROM certificates WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_certificate,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "certificates",
                id: id.to_string(),
            })
    }

    pub fn update_certificate(&self, id: &str, input: &NewCertificate) -> Result<Certificate> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE certificates SET name = ?2, issuer = ?3, issued_on = ?4, expires_on = ?5,
             credential_url = ?6, updated_at = ?7
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.name,
                input.issuer.as_deref().unwrap_or(""),
                input.issued_on.as_deref().unwrap_or(""),
                input.expires_on.as_deref().unwrap_or(""),
                input.credential_url.as_deref().unwrap_or(""),
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "certificates",
                id: id.to_string(),
            });
        }
        self.get_certificate(id)
    }

    pub fn soft_delete_certificate(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE certificates SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "certificates",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_certificates(&self) -> Result<Vec<Certificate>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM certificates WHERE deleted_at IS NULL ORDER BY issued_on DESC, name ASC",
        )?;
        let rows = stmt.query_map([], row_certificate)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- Positions ---

    pub fn create_position(&self, input: &NewPosition) -> Result<Position> {
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO positions (id, title, organization, location, start_date, end_date, description, lang, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                id,
                input.title,
                input.organization.as_deref().unwrap_or(""),
                input.location.as_deref().unwrap_or(""),
                input.start_date.as_deref().unwrap_or(""),
                input.end_date,
                input.description.as_deref().unwrap_or(""),
                input.lang,
                now,
                now,
            ],
        )?;
        self.get_position(&id)
    }

    pub fn get_position(&self, id: &str) -> Result<Position> {
        self.conn
            .query_row(
                "SELECT * FROM positions WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_position,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "positions",
                id: id.to_string(),
            })
    }

    pub fn update_position(&self, id: &str, input: &NewPosition) -> Result<Position> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE positions SET title = ?2, organization = ?3, location = ?4, start_date = ?5,
             end_date = ?6, description = ?7, lang = ?8, updated_at = ?9
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.title,
                input.organization.as_deref().unwrap_or(""),
                input.location.as_deref().unwrap_or(""),
                input.start_date.as_deref().unwrap_or(""),
                input.end_date,
                input.description.as_deref().unwrap_or(""),
                input.lang,
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "positions",
                id: id.to_string(),
            });
        }
        self.get_position(id)
    }

    pub fn soft_delete_position(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self
            .conn
            .execute(
                "UPDATE positions SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
                params![id, now],
            )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "positions",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_positions(&self) -> Result<Vec<Position>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM positions WHERE deleted_at IS NULL ORDER BY start_date DESC, title ASC",
        )?;
        let rows = stmt.query_map([], row_position)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- Skills ---

    pub fn create_skill(&self, input: &NewSkill) -> Result<Skill> {
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn.execute(
            "INSERT INTO skills (id, name, category, level, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                id,
                input.name,
                input.category.as_deref().unwrap_or(""),
                input.level,
                now,
                now,
            ],
        )?;
        self.get_skill(&id)
    }

    pub fn get_skill(&self, id: &str) -> Result<Skill> {
        self.conn
            .query_row(
                "SELECT * FROM skills WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_skill,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "skills",
                id: id.to_string(),
            })
    }

    pub fn update_skill(&self, id: &str, input: &NewSkill) -> Result<Skill> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE skills SET name = ?2, category = ?3, level = ?4, updated_at = ?5
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.name,
                input.category.as_deref().unwrap_or(""),
                input.level,
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "skills",
                id: id.to_string(),
            });
        }
        self.get_skill(id)
    }

    pub fn soft_delete_skill(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE skills SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "skills",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_skills(&self) -> Result<Vec<Skill>> {
        let mut stmt = self
            .conn
            .prepare("SELECT * FROM skills WHERE deleted_at IS NULL ORDER BY name ASC")?;
        let rows = stmt.query_map([], row_skill)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn link_position_skill(&self, position_id: &str, skill_id: &str) -> Result<()> {
        self.get_position(position_id)?;
        self.get_skill(skill_id)?;
        self.conn.execute(
            "INSERT INTO position_skills (position_id, skill_id) VALUES (?1, ?2)",
            params![position_id, skill_id],
        )?;
        Ok(())
    }

    /// All (position_id, skill_id) links whose position and skill are not soft-deleted.
    pub fn list_position_skill_links(&self) -> Result<Vec<(String, String)>> {
        let mut stmt = self.conn.prepare(
            "SELECT ps.position_id, ps.skill_id FROM position_skills ps
             JOIN positions p ON p.id = ps.position_id AND p.deleted_at IS NULL
             JOIN skills s ON s.id = ps.skill_id AND s.deleted_at IS NULL
             ORDER BY ps.position_id, s.name",
        )?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(Into::into)
    }

    /// Replace the skill set of a position in one transaction.
    pub fn set_position_skills(&self, position_id: &str, skill_ids: &[String]) -> Result<()> {
        self.get_position(position_id)?;
        for id in skill_ids {
            self.get_skill(id)?;
        }
        let tx = self.conn.unchecked_transaction()?;
        tx.execute(
            "DELETE FROM position_skills WHERE position_id = ?1",
            params![position_id],
        )?;
        for id in skill_ids {
            tx.execute(
                "INSERT OR IGNORE INTO position_skills (position_id, skill_id) VALUES (?1, ?2)",
                params![position_id, id],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn link_project_skill(&self, project_id: &str, skill_id: &str) -> Result<()> {
        self.get_project(project_id)?;
        self.get_skill(skill_id)?;
        self.conn.execute(
            "INSERT INTO project_skills (project_id, skill_id) VALUES (?1, ?2)",
            params![project_id, skill_id],
        )?;
        Ok(())
    }

    // --- Achievements ---

    pub fn create_achievement(&self, input: &NewAchievement) -> Result<Achievement> {
        let id = new_id();
        let now = now_rfc3339_utc();
        if let Some(pid) = &input.position_id {
            self.get_position(pid)?;
        }
        self.conn.execute(
            "INSERT INTO achievements (id, text, metric, position_id, project_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                id,
                input.text,
                input.metric,
                input.position_id,
                input.project_id,
                now,
                now,
            ],
        )?;
        self.get_achievement(&id)
    }

    pub fn get_achievement(&self, id: &str) -> Result<Achievement> {
        self.conn
            .query_row(
                "SELECT * FROM achievements WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_achievement,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "achievements",
                id: id.to_string(),
            })
    }

    pub fn update_achievement(&self, id: &str, input: &NewAchievement) -> Result<Achievement> {
        let now = now_rfc3339_utc();
        if let Some(pid) = &input.position_id {
            self.get_position(pid)?;
        }
        let n = self.conn.execute(
            "UPDATE achievements SET text = ?2, metric = ?3, position_id = ?4, project_id = ?5, updated_at = ?6
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.text,
                input.metric,
                input.position_id,
                input.project_id,
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "achievements",
                id: id.to_string(),
            });
        }
        self.get_achievement(id)
    }

    pub fn soft_delete_achievement(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE achievements SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "achievements",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_achievements(&self) -> Result<Vec<Achievement>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM achievements WHERE deleted_at IS NULL ORDER BY created_at ASC",
        )?;
        let rows = stmt.query_map([], row_achievement)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- CV versions ---

    pub fn create_cv_version(&self, input: &NewCvVersion) -> Result<CvVersion> {
        let id = new_id();
        let now = now_rfc3339_utc();
        let section_order = match &input.section_order {
            Some(v) => serde_json::to_string(v)?,
            None => DEFAULT_SECTION_ORDER.to_string(),
        };
        let layout_json = layout_to_json(input.layout.as_ref())?;
        self.conn.execute(
            "INSERT INTO cv_versions (id, name, language, template_id, section_order, preserve_diacritics, created_at, updated_at, layout_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                id,
                input.name,
                input.language,
                input.template_id.as_deref().unwrap_or(""),
                section_order,
                if input.preserve_diacritics.unwrap_or(false) {
                    1
                } else {
                    0
                },
                now,
                now,
                layout_json,
            ],
        )?;
        self.get_cv_version(&id)
    }

    pub fn duplicate_cv_version(&self, id: &str, new_name: &str) -> Result<CvVersion> {
        let tx = self.conn.unchecked_transaction()?;
        let source = self.get_cv_version(id)?;
        let items = self.list_cv_items(id)?;
        let copy_id = new_id();
        let now = now_rfc3339_utc();
        tx.execute(
            "INSERT INTO cv_versions (id, name, language, template_id, section_order, preserve_diacritics, layout_json, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
            params![
                copy_id,
                new_name,
                source.language,
                source.template_id,
                source.section_order,
                source.preserve_diacritics,
                source.layout_json,
                now,
            ],
        )?;
        for item in items {
            tx.execute(
                "INSERT INTO cv_items (id, cv_id, fact_type, fact_id, overrides_json, hidden, sort_order, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
                params![
                    new_id(),
                    copy_id,
                    item.fact_type,
                    item.fact_id,
                    item.overrides_json,
                    item.hidden,
                    item.sort_order,
                    now,
                ],
            )?;
        }
        let mut claims = self
            .conn
            .prepare("SELECT id FROM cv_claims WHERE cv_id=?1")?;
        let ids = claims
            .query_map([id], |r| r.get::<_, String>(0))?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        for claim_id in ids {
            tx.execute("INSERT INTO cv_claims(id,cv_id,item_kind,item_id,text,evidence_json,status,checks_json,created_at,decided_at) SELECT ?1,?2,item_kind,item_id,text,evidence_json,status,checks_json,?3,decided_at FROM cv_claims WHERE id=?4",params![new_id(),copy_id,now,claim_id])?;
        }
        let copy = self.get_cv_version(&copy_id)?;
        tx.commit()?;
        Ok(copy)
    }

    pub fn get_cv_version(&self, id: &str) -> Result<CvVersion> {
        self.conn
            .query_row(
                "SELECT * FROM cv_versions WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_cv_version,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "cv_versions",
                id: id.to_string(),
            })
    }

    pub fn update_cv_version(&self, id: &str, input: &NewCvVersion) -> Result<CvVersion> {
        let now = now_rfc3339_utc();
        let section_order = match &input.section_order {
            Some(v) => serde_json::to_string(v)?,
            None => self.get_cv_version(id)?.section_order,
        };
        let layout_json = match &input.layout {
            Some(_) => layout_to_json(input.layout.as_ref())?,
            None => self.get_cv_version(id)?.layout_json,
        };
        let n = self.conn.execute(
            "UPDATE cv_versions SET name = ?2, language = ?3, template_id = ?4, section_order = ?5,
             preserve_diacritics = ?6, updated_at = ?7, layout_json = ?8
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.name,
                input.language,
                input.template_id.as_deref().unwrap_or(""),
                section_order,
                if input.preserve_diacritics.unwrap_or(false) {
                    1
                } else {
                    0
                },
                now,
                layout_json,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "cv_versions",
                id: id.to_string(),
            });
        }
        self.get_cv_version(id)
    }

    pub fn soft_delete_cv_version(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE cv_versions SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "cv_versions",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_cv_versions(&self) -> Result<Vec<CvVersion>> {
        let mut stmt = self
            .conn
            .prepare("SELECT * FROM cv_versions WHERE deleted_at IS NULL ORDER BY name ASC")?;
        let rows = stmt.query_map([], row_cv_version)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    // --- CV items ---

    pub fn get_cv_item(&self, id: &str) -> Result<CvItem> {
        self.conn
            .query_row(
                "SELECT * FROM cv_items WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_cv_item,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "cv_items",
                id: id.to_string(),
            })
    }

    pub fn list_cv_items(&self, cv_id: &str) -> Result<Vec<CvItem>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM cv_items WHERE cv_id = ?1 AND deleted_at IS NULL ORDER BY sort_order ASC",
        )?;
        let rows = stmt.query_map(params![cv_id], row_cv_item)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn add_cv_item(
        &self,
        cv_id: &str,
        fact_type: &str,
        fact_id: &str,
        sort_order: i32,
    ) -> Result<CvItem> {
        self.get_cv_version(cv_id)?;
        if !fact_exists(&self.conn, fact_type, fact_id)?
            || load_fact_json(&self.conn, fact_type, fact_id)?
                .is_some_and(|v| v.get("status").is_some_and(|s| s != "verified"))
        {
            return Err(Error::FactUnavailable {
                fact_type: fact_type.to_string(),
                fact_id: fact_id.to_string(),
            });
        }
        let id = new_id();
        let now = now_rfc3339_utc();
        self.conn
            .execute(
                "INSERT INTO cv_items (id, cv_id, fact_type, fact_id, sort_order, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, cv_id, fact_type, fact_id, sort_order, now, now],
            )
            .map_err(|e| {
                if let rusqlite::Error::SqliteFailure(err, _) = &e {
                    if err.extended_code == rusqlite::ffi::SQLITE_CONSTRAINT_UNIQUE {
                        return Error::UniqueViolation {
                            detail: format!("cv item already exists for {fact_type}/{fact_id}"),
                        };
                    }
                }
                Error::Sqlite(e)
            })?;
        self.get_cv_item(&id)
    }

    pub fn update_cv_item(&self, id: &str, input: &UpdateCvItem) -> Result<CvItem> {
        let current = self.get_cv_item(id)?;
        let hidden = input.hidden.unwrap_or(current.hidden);
        let sort_order = input.sort_order.unwrap_or(current.sort_order);
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE cv_items SET hidden = ?2, sort_order = ?3, updated_at = ?4
             WHERE id = ?1 AND deleted_at IS NULL",
            params![id, if hidden { 1 } else { 0 }, sort_order, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "cv_items",
                id: id.to_string(),
            });
        }
        self.get_cv_item(id)
    }

    pub fn set_cv_item_override(&self, item_id: &str, overrides: serde_json::Value) -> Result<()> {
        let now = now_rfc3339_utc();
        let json = serde_json::to_string(&overrides)?;
        let n = self.conn.execute(
            "UPDATE cv_items SET overrides_json = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![item_id, json, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "cv_items",
                id: item_id.to_string(),
            });
        }
        Ok(())
    }

    pub fn soft_delete_cv_item(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE cv_items SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "cv_items",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn resolve_cv(&self, cv_id: &str) -> Result<ResolvedCv> {
        let cv = self.get_cv_version(cv_id)?;
        let section_order: serde_json::Value =
            serde_json::from_str(&cv.section_order).unwrap_or(serde_json::json!([]));
        let items_rows = self.list_cv_items(cv_id)?;
        let mut items = Vec::new();
        for item in items_rows {
            if item.hidden {
                continue;
            }
            let Some(mut data) = load_fact_json(&self.conn, &item.fact_type, &item.fact_id)? else {
                continue;
            };
            if data.get("status").is_some_and(|s| s != "verified") {
                continue;
            }
            if let Some(ref overrides_raw) = item.overrides_json {
                let patch: serde_json::Value = serde_json::from_str(overrides_raw)?;
                json_merge(&mut data, &patch);
            }
            self.apply_accepted_claim(cv_id, &item.fact_type, &item.fact_id, &mut data)?;
            items.push(ResolvedCvItem {
                fact_type: item.fact_type,
                fact_id: item.fact_id,
                sort_order: item.sort_order,
                data,
            });
        }
        Ok(ResolvedCv {
            cv_id: cv.id,
            name: cv.name,
            language: cv.language,
            template_id: cv.template_id,
            section_order,
            preserve_diacritics: cv.preserve_diacritics,
            layout: serde_json::from_str(&cv.layout_json).unwrap_or(serde_json::json!({})),
            items,
        })
    }

    // --- Applications ---

    pub fn create_application(&self, input: &NewApplication) -> Result<Application> {
        let id = new_id();
        let now = now_rfc3339_utc();
        if let Some(cv_id) = &input.cv_version_id {
            self.get_cv_version(cv_id)?;
        }
        self.conn.execute(
            "INSERT INTO applications (id, company, role, url, status, applied_on, next_action, next_action_on, notes, cv_version_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                id,
                input.company,
                input.role.as_deref().unwrap_or(""),
                input.url.as_deref().unwrap_or(""),
                input.status,
                input.applied_on.as_deref().unwrap_or(""),
                input.next_action.as_deref().unwrap_or(""),
                input.next_action_on.as_deref().unwrap_or(""),
                input.notes.as_deref().unwrap_or(""),
                input.cv_version_id,
                now,
                now,
            ],
        )?;
        self.get_application(&id)
    }

    pub fn get_application(&self, id: &str) -> Result<Application> {
        self.conn
            .query_row(
                "SELECT * FROM applications WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                row_application,
            )
            .optional()?
            .ok_or_else(|| Error::NotFound {
                entity: "applications",
                id: id.to_string(),
            })
    }

    pub fn update_application(&self, id: &str, input: &NewApplication) -> Result<Application> {
        let now = now_rfc3339_utc();
        if let Some(cv_id) = &input.cv_version_id {
            self.get_cv_version(cv_id)?;
        }
        let n = self.conn.execute(
            "UPDATE applications SET company = ?2, role = ?3, url = ?4, status = ?5, applied_on = ?6,
             next_action = ?7, next_action_on = ?8, notes = ?9, cv_version_id = ?10, updated_at = ?11, revision = revision + 1
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                id,
                input.company,
                input.role.as_deref().unwrap_or(""),
                input.url.as_deref().unwrap_or(""),
                input.status,
                input.applied_on.as_deref().unwrap_or(""),
                input.next_action.as_deref().unwrap_or(""),
                input.next_action_on.as_deref().unwrap_or(""),
                input.notes.as_deref().unwrap_or(""),
                input.cv_version_id,
                now,
            ],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "applications",
                id: id.to_string(),
            });
        }
        self.get_application(id)
    }

    pub fn soft_delete_application(&self, id: &str) -> Result<()> {
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE applications SET deleted_at = ?2, updated_at = ?2, revision = revision + 1 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "applications",
                id: id.to_string(),
            });
        }
        Ok(())
    }

    pub fn list_applications(&self) -> Result<Vec<Application>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM applications WHERE deleted_at IS NULL ORDER BY updated_at DESC",
        )?;
        let rows = stmt.query_map([], row_application)?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn snapshot_application(&self, application_id: &str, cv_id: &str) -> Result<()> {
        let resolved = self.resolve_cv(cv_id)?;
        let snapshot = serde_json::to_string(&resolved)?;
        let now = now_rfc3339_utc();
        let n = self.conn.execute(
            "UPDATE applications SET cv_snapshot_json = ?2, cv_version_id = ?3, updated_at = ?4, revision = revision + 1
             WHERE id = ?1 AND deleted_at IS NULL",
            params![application_id, snapshot, cv_id, now],
        )?;
        if n == 0 {
            return Err(Error::NotFound {
                entity: "applications",
                id: application_id.to_string(),
            });
        }
        Ok(())
    }
}
