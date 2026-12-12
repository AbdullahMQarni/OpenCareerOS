use rusqlite::Row;

use crate::models::{Achievement, Application, CvItem, CvVersion, Position, Skill};

fn opt_str(row: &Row<'_>, idx: &str) -> rusqlite::Result<Option<String>> {
    row.get::<_, Option<String>>(idx)
}

pub(crate) fn row_position(row: &Row<'_>) -> rusqlite::Result<Position> {
    Ok(Position {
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
        id: row.get("id")?,
        name: row.get("name")?,
        language: row.get("language")?,
        template_id: row.get("template_id")?,
        section_order: row.get("section_order")?,
        preserve_diacritics: row.get::<_, i32>("preserve_diacritics")? != 0,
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
