//! Read-only career facts for AI disclosure and requests. Contacts and URLs are excluded.
use crate::{Db, Result};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ContextMode {
    None,
    Profile,
    All,
}

#[derive(Debug)]
pub struct ContextText {
    pub text: String,
    pub facts: usize,
}

pub fn career_context(db: &Db, mode: ContextMode) -> Result<ContextText> {
    let mut lines = Vec::new();
    if mode == ContextMode::None {
        return Ok(ContextText {
            text: String::new(),
            facts: 0,
        });
    }
    // Explicit field allowlists: never serialize entire records into a prompt.
    append(
        db,
        &mut lines,
        "profile",
        "SELECT id, full_name, headline, summary FROM profile WHERE deleted_at IS NULL ORDER BY id",
        &[],
    )?;
    append(
        db,
        &mut lines,
        "skill",
        "SELECT id, name, category, level FROM skills WHERE status = 'verified' AND deleted_at IS NULL ORDER BY name, id",
        &[],
    )?;
    if mode == ContextMode::All {
        // "Everything" means everything the app stores about the user, including contact
        // details; the preview shows the exact text before anything is sent.
        append(
            db,
            &mut lines,
            "contact",
            "SELECT id, kind, value, label FROM contacts WHERE deleted_at IS NULL ORDER BY id",
            &[],
        )?;
        let mut stmt = db.connection().prepare("SELECT id, title, organization, start_date, end_date, description FROM positions WHERE status = 'verified' AND deleted_at IS NULL ORDER BY start_date DESC, id")?;
        let positions = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Option<String>>(4)?,
                r.get::<_, String>(5)?,
            ))
        })?;
        for position in positions {
            let (id, title, company, start, end, summary) = position?;
            lines.push(format!(
                "[position:{id}] {title} at {company}, {start} to {} — {summary}",
                end.as_deref().unwrap_or("present")
            ));
            let linked: Option<String> = db.connection().query_row(
                "SELECT group_concat(s.name, ', ') FROM position_skills ps JOIN skills s ON s.id = ps.skill_id WHERE ps.position_id = ?1 AND s.deleted_at IS NULL AND s.status = 'verified'",
                [&id],
                |r| r.get(0),
            )?;
            if let Some(skills) = linked.filter(|s| !s.is_empty()) {
                lines.push(format!("  skills used: {skills}"));
            }
            append(db, &mut lines, "achievement", "SELECT id, text, metric FROM achievements WHERE status = 'verified' AND deleted_at IS NULL AND position_id = ?1 ORDER BY id", &[&id])?;
        }
        append(db, &mut lines, "achievement", "SELECT a.id, a.text, a.metric FROM achievements a WHERE a.deleted_at IS NULL AND a.status = 'verified' AND a.position_id IS NULL AND (a.project_id IS NULL OR EXISTS (SELECT 1 FROM projects p WHERE p.id = a.project_id AND p.deleted_at IS NULL AND p.status = 'verified')) ORDER BY a.id", &[])?;
        append(db, &mut lines, "education", "SELECT id, institution, degree, field, start_date, end_date, description FROM education WHERE status = 'verified' AND deleted_at IS NULL ORDER BY start_date DESC, id", &[])?;
        append(db, &mut lines, "language", "SELECT id, name, proficiency FROM languages WHERE status = 'verified' AND deleted_at IS NULL ORDER BY name, id", &[])?;
        append(db, &mut lines, "project", "SELECT id, name, description, start_date, end_date, url FROM projects WHERE status = 'verified' AND deleted_at IS NULL ORDER BY start_date DESC, id", &[])?;
        append(db, &mut lines, "certificate", "SELECT id, name, issuer, issued_on, expires_on, credential_url FROM certificates WHERE status = 'verified' AND deleted_at IS NULL ORDER BY issued_on DESC, id", &[])?;
        // Job-search workspace data, newest application first. URLs and CV snapshots stay out.
        append(db, &mut lines, "application", "SELECT id, company, role, status, applied_on, next_action, next_action_on, url, notes FROM applications WHERE deleted_at IS NULL ORDER BY applied_on DESC, created_at DESC, id", &[])?;
        append(
            db,
            &mut lines,
            "cv",
            "SELECT id, name, language FROM cv_versions WHERE deleted_at IS NULL ORDER BY name, id",
            &[],
        )?;
    }
    Ok(ContextText {
        facts: lines.len(),
        text: lines.join("\n"),
    })
}

fn append(
    db: &Db,
    lines: &mut Vec<String>,
    kind: &str,
    sql: &str,
    params: &[&dyn rusqlite::ToSql],
) -> Result<()> {
    let mut stmt = db.connection().prepare(sql)?;
    let count = stmt.column_count();
    let rows = stmt.query_map(params, |row| {
        let id: String = row.get(0)?;
        let mut fields = Vec::new();
        for i in 1..count {
            if let Some(value) = row.get::<_, Option<String>>(i)? {
                if !value.is_empty() {
                    fields.push(value);
                }
            }
        }
        let indent = if kind == "achievement" { "  " } else { "" };
        Ok(format!("{indent}[{kind}:{id}] {}", fields.join(" — ")))
    })?;
    for row in rows {
        lines.push(row?);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::*;

    #[test]
    fn empty_context_and_mode_serialization() {
        let db = open_in_memory().unwrap();
        for mode in [ContextMode::None, ContextMode::Profile, ContextMode::All] {
            let c = career_context(&db, mode).unwrap();
            assert_eq!(c.text, "");
            assert_eq!(c.facts, 0);
            let value = serde_json::to_value(mode).unwrap();
            assert_eq!(serde_json::from_value::<ContextMode>(value).unwrap(), mode);
        }
    }

    #[test]
    fn modes_ids_order_nesting_and_privacy() {
        let db = open_in_memory().unwrap();
        let profile = db
            .upsert_profile(&NewProfile {
                full_name: Some("مريم".into()),
                headline: Some("Engineer".into()),
                summary: Some("Builds systems".into()),
                ..Default::default()
            })
            .unwrap();
        for kind in ["email", "phone", "url"] {
            db.create_contact(&NewContact {
                kind: kind.into(),
                value: "PRIVATE-CONTACT".into(),
                label: None,
            })
            .unwrap();
        }
        let old = db
            .create_position(&NewPosition {
                title: "Old".into(),
                start_date: Some("2019-03".into()),
                end_date: Some("2022-06".into()),
                ..Default::default()
            })
            .unwrap();
        let new = db
            .create_position(&NewPosition {
                title: "New".into(),
                start_date: Some("2023-01".into()),
                ..Default::default()
            })
            .unwrap();
        let achievement = db
            .create_achievement(&NewAchievement {
                text: "Delivered system".into(),
                position_id: Some(new.id.clone()),
                ..Default::default()
            })
            .unwrap();
        let linked = db
            .create_skill(&NewSkill {
                name: "Rust".into(),
                ..Default::default()
            })
            .unwrap();
        db.link_position_skill(&new.id, &linked.id).unwrap();
        let plain = db
            .create_skill(&NewSkill {
                name: "Writing".into(),
                ..Default::default()
            })
            .unwrap();
        let education = db
            .create_education(&NewEducation {
                institution: "University".into(),
                ..Default::default()
            })
            .unwrap();
        let language = db
            .create_language(&NewLanguage {
                name: "Arabic".into(),
                ..Default::default()
            })
            .unwrap();
        let project = db
            .create_project(&NewProject {
                name: "Project".into(),
                url: Some("PRIVATE-URL".into()),
                ..Default::default()
            })
            .unwrap();
        let certificate = db
            .create_certificate(&NewCertificate {
                name: "Certificate".into(),
                credential_url: Some("PRIVATE-URL".into()),
                ..Default::default()
            })
            .unwrap();
        let none = career_context(&db, ContextMode::None).unwrap();
        assert_eq!(none.text, "");
        let profile_text = career_context(&db, ContextMode::Profile).unwrap();
        assert_eq!(profile_text.facts, 3);
        for id in [&profile.id, &linked.id, &plain.id] {
            assert!(profile_text.text.contains(id));
        }
        assert!(!profile_text.text.contains(&new.id));
        let all = career_context(&db, ContextMode::All).unwrap();
        assert_eq!(all.facts, 14);
        for (kind, id) in [
            ("position", &new.id),
            ("position", &old.id),
            ("achievement", &achievement.id),
            ("education", &education.id),
            ("language", &language.id),
            ("project", &project.id),
            ("certificate", &certificate.id),
        ] {
            assert!(all.text.contains(&format!("[{kind}:{id}]")));
        }
        let new_index = all.text.find(&new.id).unwrap();
        let achievement_index = all.text.find(&achievement.id).unwrap();
        let old_index = all.text.find(&old.id).unwrap();
        assert!(new_index < achievement_index && achievement_index < old_index);
        assert!(all
            .text
            .contains(&format!("\n  [achievement:{}]", achievement.id)));
        // "Everything" includes contact details and links; profile mode never does.
        assert!(all.text.contains("PRIVATE-CONTACT"));
        assert!(all.text.contains("PRIVATE-URL"));
        assert!(!profile_text.text.contains("PRIVATE"));
    }

    #[test]
    fn deleted_facts_and_children_of_deleted_positions_are_excluded() {
        let db = open_in_memory().unwrap();
        let p = db
            .create_position(&NewPosition {
                title: "Removed".into(),
                ..Default::default()
            })
            .unwrap();
        let a = db
            .create_achievement(&NewAchievement {
                text: "Hidden child".into(),
                position_id: Some(p.id.clone()),
                ..Default::default()
            })
            .unwrap();
        db.soft_delete_position(&p.id).unwrap();
        assert!(!career_context(&db, ContextMode::All)
            .unwrap()
            .text
            .contains(&a.id));
        db.upsert_profile(&NewProfile {
            full_name: Some("Removed".into()),
            ..Default::default()
        })
        .unwrap();
        db.create_skill(&NewSkill {
            name: "Removed".into(),
            ..Default::default()
        })
        .unwrap();
        db.create_education(&NewEducation {
            institution: "Removed".into(),
            ..Default::default()
        })
        .unwrap();
        db.create_language(&NewLanguage {
            name: "Removed".into(),
            ..Default::default()
        })
        .unwrap();
        db.create_project(&NewProject {
            name: "Removed".into(),
            ..Default::default()
        })
        .unwrap();
        db.create_certificate(&NewCertificate {
            name: "Removed".into(),
            ..Default::default()
        })
        .unwrap();
        for table in [
            "profile",
            "skills",
            "education",
            "languages",
            "projects",
            "certificates",
            "achievements",
        ] {
            db.connection()
                .execute(&format!("UPDATE {table} SET deleted_at = '2026-01-01'"), [])
                .unwrap();
        }
        for mode in [ContextMode::Profile, ContextMode::All] {
            let c = career_context(&db, mode).unwrap();
            assert_eq!(c.facts, 0);
            assert!(c.text.is_empty());
        }
    }
}
