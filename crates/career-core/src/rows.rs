use rusqlite::Row;

use crate::models::{
    Achievement, Application, Certificate, Contact, CvItem, CvVersion, Education, Language,
    Position, Profile, Project, Skill,
};

fn opt_str(row: &Row<'_>, idx: &str) -> rusqlite::Result<Option<String>> {
    row.get::<_, Option<String>>(idx)
}

pub(crate) fn row_profile(row: &Row<'_>) -> rusqlite::Result<Profile> {
    Ok(Profile {
        id: row.get("id")?,
        full_name: row.get("full_name")?,
        headline: row.get("headline")?,
        summary: row.get("summary")?,
        location: row.get("location")?,
        lang: opt_str(row, "lang")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_contact(row: &Row<'_>) -> rusqlite::Result<Contact> {
    Ok(Contact {
        id: row.get("id")?,
        kind: row.get("kind")?,
        value: row.get("value")?,
        label: row.get("label")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_education(row: &Row<'_>) -> rusqlite::Result<Education> {
    Ok(Education {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        institution: row.get("institution")?,
        degree: row.get("degree")?,
        field: row.get("field")?,
        start_date: row.get("start_date")?,
        end_date: row.get("end_date")?,
        description: row.get("description")?,
        lang: opt_str(row, "lang")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_language(row: &Row<'_>) -> rusqlite::Result<Language> {
    Ok(Language {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        name: row.get("name")?,
        proficiency: row.get("proficiency")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_project(row: &Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        name: row.get("name")?,
        description: row.get("description")?,
        url: row.get("url")?,
        start_date: row.get("start_date")?,
        end_date: row.get("end_date")?,
        position_id: opt_str(row, "position_id")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_certificate(row: &Row<'_>) -> rusqlite::Result<Certificate> {
    Ok(Certificate {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        name: row.get("name")?,
        issuer: row.get("issuer")?,
        issued_on: row.get("issued_on")?,
        expires_on: row.get("expires_on")?,
        credential_url: row.get("credential_url")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_position(row: &Row<'_>) -> rusqlite::Result<Position> {
    Ok(Position {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        title: row.get("title")?,
        organization: row.get("organization")?,
        location: row.get("location")?,
        start_date: row.get("start_date")?,
        end_date: opt_str(row, "end_date")?,
        description: row.get("description")?,
        lang: opt_str(row, "lang")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_skill(row: &Row<'_>) -> rusqlite::Result<Skill> {
    Ok(Skill {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        name: row.get("name")?,
        category: row.get("category")?,
        level: opt_str(row, "level")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_achievement(row: &Row<'_>) -> rusqlite::Result<Achievement> {
    Ok(Achievement {
        status: row.get("status")?,
        source: row.get("source")?,
        source_detail: row.get("source_detail")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        text: row.get("text")?,
        metric: opt_str(row, "metric")?,
        position_id: opt_str(row, "position_id")?,
        project_id: opt_str(row, "project_id")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_cv_version(row: &Row<'_>) -> rusqlite::Result<CvVersion> {
    Ok(CvVersion {
        origin: row.get("origin")?,
        revision: row.get("revision")?,
        id: row.get("id")?,
        name: row.get("name")?,
        language: row.get("language")?,
        template_id: row.get("template_id")?,
        section_order: row.get("section_order")?,
        preserve_diacritics: row.get::<_, i32>("preserve_diacritics")? != 0,
        layout_json: row.get("layout_json")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_cv_item(row: &Row<'_>) -> rusqlite::Result<CvItem> {
    Ok(CvItem {
        id: row.get("id")?,
        cv_id: row.get("cv_id")?,
        fact_type: row.get("fact_type")?,
        fact_id: row.get("fact_id")?,
        overrides_json: opt_str(row, "overrides_json")?,
        hidden: row.get::<_, i32>("hidden")? != 0,
        sort_order: row.get("sort_order")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}

pub(crate) fn row_application(row: &Row<'_>) -> rusqlite::Result<Application> {
    Ok(Application {
        revision: row.get("revision")?,
        id: row.get("id")?,
        company: row.get("company")?,
        role: row.get("role")?,
        url: row.get("url")?,
        status: row.get("status")?,
        applied_on: row.get("applied_on")?,
        next_action: row.get("next_action")?,
        next_action_on: row.get("next_action_on")?,
        notes: row.get("notes")?,
        cv_version_id: opt_str(row, "cv_version_id")?,
        cv_snapshot_json: opt_str(row, "cv_snapshot_json")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: opt_str(row, "deleted_at")?,
    })
}
