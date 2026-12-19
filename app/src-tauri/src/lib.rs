use std::path::PathBuf;
use std::sync::Mutex;

mod agent;
mod ai;
mod cv_document;

use career_core::{
    CvItem, CvVersion, Db, NewAchievement, NewApplication, NewCertificate, NewContact,
    NewCvVersion, NewEducation, NewLanguage, NewPosition, NewProfile, NewProject, NewSkill,
    Profile, ResolvedCv, UpdateCvItem,
};
use serde::Serialize;
use serde_json::Value;
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

struct DbState {
    db: std::sync::Arc<Mutex<Db>>,
    path: PathBuf,
    /// User `.typ` templates; scanned on every list/render so new files show up without a restart.
    templates_dir: PathBuf,
    skills_dir: PathBuf,
}

#[derive(Serialize)]
struct AppInfo {
    version: String,
    db_path: String,
    schema_version: i64,
}

#[tauri::command]
fn app_info(state: State<'_, DbState>) -> Result<AppInfo, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let schema_version = db
        .connection()
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|e| e.to_string())?;
    Ok(AppInfo {
        version: env!("CARGO_PKG_VERSION").to_owned(),
        db_path: state.path.to_string_lossy().into_owned(),
        schema_version,
    })
}

#[tauri::command]
fn kb_list(state: State<'_, DbState>, entity: String) -> Result<Value, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    match entity.as_str() {
        "positions" => serde_json::to_value(db.list_positions().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "skills" => serde_json::to_value(db.list_skills().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "achievements" => serde_json::to_value(db.list_achievements().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "education" => serde_json::to_value(db.list_education().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "languages" => serde_json::to_value(db.list_languages().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "projects" => serde_json::to_value(db.list_projects().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "certificates" => serde_json::to_value(db.list_certificates().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "contacts" => serde_json::to_value(db.list_contacts().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        "applications" => serde_json::to_value(db.list_applications().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string()),
        _ => Err("Unknown knowledge-base entity".into()),
    }
}

#[tauri::command]
fn kb_create(state: State<'_, DbState>, entity: String, input: Value) -> Result<Value, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    match entity.as_str() {
        "positions" => {
            let input: NewPosition = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_position(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "skills" => {
            let input: NewSkill = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_skill(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "achievements" => {
            let input: NewAchievement = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_achievement(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "education" => {
            let input: NewEducation = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_education(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "languages" => {
            let input: NewLanguage = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_language(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "projects" => {
            let input: NewProject = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_project(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "certificates" => {
            let input: NewCertificate = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_certificate(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "contacts" => {
            let input: NewContact = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_contact(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "applications" => {
            let input: NewApplication = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.create_application(&input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        _ => Err("Unknown knowledge-base entity".into()),
    }
}

#[tauri::command]
fn kb_update(
    state: State<'_, DbState>,
    entity: String,
    id: String,
    input: Value,
) -> Result<Value, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    match entity.as_str() {
        "positions" => {
            let input: NewPosition = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.update_position(&id, &input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "skills" => {
            let input: NewSkill = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.update_skill(&id, &input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "achievements" => {
            let input: NewAchievement = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(
                db.update_achievement(&id, &input)
                    .map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())
        }
        "education" => {
            let input: NewEducation = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(
                db.update_education(&id, &input)
                    .map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())
        }
        "languages" => {
            let input: NewLanguage = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.update_language(&id, &input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "projects" => {
            let input: NewProject = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.update_project(&id, &input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "certificates" => {
            let input: NewCertificate = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(
                db.update_certificate(&id, &input)
                    .map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())
        }
        "contacts" => {
            let input: NewContact = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(db.update_contact(&id, &input).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        "applications" => {
            let input: NewApplication = serde_json::from_value(input).map_err(|e| e.to_string())?;
            serde_json::to_value(
                db.update_application(&id, &input)
                    .map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())
        }
        _ => Err("Unknown knowledge-base entity".into()),
    }
}

#[tauri::command]
fn kb_delete(state: State<'_, DbState>, entity: String, id: String) -> Result<(), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    match entity.as_str() {
        "positions" => db.soft_delete_position(&id).map_err(|e| e.to_string()),
        "skills" => db.soft_delete_skill(&id).map_err(|e| e.to_string()),
        "achievements" => db.soft_delete_achievement(&id).map_err(|e| e.to_string()),
        "education" => db.soft_delete_education(&id).map_err(|e| e.to_string()),
        "languages" => db.soft_delete_language(&id).map_err(|e| e.to_string()),
        "projects" => db.soft_delete_project(&id).map_err(|e| e.to_string()),
        "certificates" => db.soft_delete_certificate(&id).map_err(|e| e.to_string()),
        "contacts" => db.soft_delete_contact(&id).map_err(|e| e.to_string()),
        "applications" => db.soft_delete_application(&id).map_err(|e| e.to_string()),
        _ => Err("Unknown knowledge-base entity".into()),
    }
}

#[derive(serde::Serialize)]
struct PositionSkillLink {
    position_id: String,
    skill_id: String,
}

#[tauri::command]
fn position_skill_links(state: State<'_, DbState>) -> Result<Vec<PositionSkillLink>, String> {
    let links = state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .list_position_skill_links()
        .map_err(|e| e.to_string())?;
    Ok(links
        .into_iter()
        .map(|(position_id, skill_id)| PositionSkillLink {
            position_id,
            skill_id,
        })
        .collect())
}

#[tauri::command]
fn set_position_skills(
    state: State<'_, DbState>,
    position_id: String,
    skill_ids: Vec<String>,
) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .set_position_skills(&position_id, &skill_ids)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn link_position_skill(
    state: State<'_, DbState>,
    position_id: String,
    skill_id: String,
) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .link_position_skill(&position_id, &skill_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn profile_get(state: State<'_, DbState>) -> Result<Option<Profile>, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .get_profile()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn profile_upsert(state: State<'_, DbState>, input: NewProfile) -> Result<Profile, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .upsert_profile(&input)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_list(state: State<'_, DbState>) -> Result<Vec<CvVersion>, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .list_cv_versions()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_create(state: State<'_, DbState>, input: NewCvVersion) -> Result<CvVersion, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .create_cv_version(&input)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_duplicate(state: State<'_, DbState>, id: String, name: String) -> Result<CvVersion, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .duplicate_cv_version(&id, &name)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_update(
    state: State<'_, DbState>,
    id: String,
    input: NewCvVersion,
) -> Result<CvVersion, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .update_cv_version(&id, &input)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_delete(state: State<'_, DbState>, id: String) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .soft_delete_cv_version(&id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_items(state: State<'_, DbState>, cv_id: String) -> Result<Vec<CvItem>, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .list_cv_items(&cv_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_item_add(
    state: State<'_, DbState>,
    cv_id: String,
    fact_type: String,
    fact_id: String,
    sort_order: i32,
) -> Result<CvItem, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .add_cv_item(&cv_id, &fact_type, &fact_id, sort_order)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_item_update(
    state: State<'_, DbState>,
    id: String,
    input: UpdateCvItem,
) -> Result<CvItem, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .update_cv_item(&id, &input)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_item_set_override(
    state: State<'_, DbState>,
    id: String,
    overrides: Value,
) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .set_cv_item_override(&id, overrides)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_item_delete(state: State<'_, DbState>, id: String) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .soft_delete_cv_item(&id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn cv_resolve(state: State<'_, DbState>, cv_id: String) -> Result<ResolvedCv, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .resolve_cv(&cv_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn application_snapshot(
    state: State<'_, DbState>,
    application_id: String,
    cv_id: String,
) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .snapshot_application(&application_id, &cv_id)
        .map_err(|e| e.to_string())
}

#[derive(Serialize)]
struct ImportReport {
    counts: std::collections::HashMap<String, usize>,
}

#[derive(Serialize)]
struct ArchiveImportReport {
    counts: std::collections::HashMap<String, usize>,
    templates: usize,
}

#[derive(Serialize)]
struct TemplateList {
    templates: Vec<career_pdf::Template>,
    problems: Vec<career_pdf::TemplateProblem>,
    folder: String,
}

#[tauri::command]
fn template_list(state: State<'_, DbState>) -> TemplateList {
    let (templates, problems) = career_pdf::all_templates(Some(&state.templates_dir));
    TemplateList {
        templates,
        problems,
        folder: state.templates_dir.to_string_lossy().into_owned(),
    }
}

fn load_cv_document(
    app: &tauri::AppHandle,
    cv_id: &str,
) -> Result<(career_pdf::CvDocument, career_pdf::Template), String> {
    let state = app.state::<DbState>();
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let resolved = db.resolve_cv(cv_id).map_err(|e| e.to_string())?;
    let profile = db.get_profile().map_err(|e| e.to_string())?;
    let contacts = db.list_contacts().map_err(|e| e.to_string())?;
    let template = career_pdf::find_template(Some(&state.templates_dir), &resolved.template_id)
        .ok_or_else(|| {
            format!(
                "template {:?} not found in {}",
                resolved.template_id,
                state.templates_dir.display()
            )
        })?;
    Ok((
        cv_document::to_document(&resolved, profile.as_ref(), &contacts),
        template,
    ))
}

/// One SVG per page, rendered by the same engine as the exported PDF.
#[tauri::command]
async fn cv_preview(app: tauri::AppHandle, cv_id: String) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (document, template) = load_cv_document(&app, &cv_id)?;
        career_pdf::render_svg_pages(&document, &template).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn cv_export_pdf(app: tauri::AppHandle, cv_id: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (document, template) = load_cv_document(&app, &cv_id)?;
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("PDF", &["pdf"])
            .set_file_name("opencareeros-cv.pdf")
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        let bytes = career_pdf::render_pdf(&document, &template).map_err(|e| e.to_string())?;
        std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_export(app: tauri::AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let name = format!(
            "opencareeros-backup-{}.json",
            chrono::Local::now().format("%Y-%m-%d")
        );
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("JSON", &["json"])
            .set_file_name(name)
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        let data = {
            let state = app.state::<DbState>();
            let db = state.db.lock().map_err(|e| e.to_string())?;
            db.export_json().map_err(|e| e.to_string())?
        };
        let bytes = serde_json::to_vec_pretty(&data).map_err(|e| e.to_string())?;
        std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_import(app: tauri::AppHandle) -> Result<Option<ImportReport>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("JSON", &["json"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
        let data: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        let state = app.state::<DbState>();
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let report = db.import_json(&data).map_err(|e| e.to_string())?;
        Ok(Some(ImportReport {
            counts: report.counts,
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_archive_export(app: tauri::AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let name = format!(
            "opencareeros-backup-{}.ocosbak",
            chrono::Local::now().format("%Y-%m-%d")
        );
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("OpenCareerOS backup", &["ocosbak"])
            .set_file_name(name)
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        let state = app.state::<DbState>();
        let db = state.db.lock().map_err(|e| e.to_string())?;
        career_core::write_archive(&db, &state.templates_dir, &path).map_err(|e| e.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_archive_import(
    app: tauri::AppHandle,
) -> Result<Option<ArchiveImportReport>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("OpenCareerOS backup", &["ocosbak"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        let state = app.state::<DbState>();
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let report = career_core::restore_archive(&db, &state.templates_dir, &path)
            .map_err(|e| e.to_string())?;
        Ok(Some(ArchiveImportReport {
            counts: report.counts,
            templates: report.templates,
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_dialog::init());
    // In-app updates (desktop only): signed releases from GitHub, see release.yml.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
    builder
        .setup(|app| {
            let directory = app.path().app_data_dir()?;
            std::fs::create_dir_all(&directory)?;
            app.manage(ai::AiState::new(directory.clone()));
            app.manage(agent::AgentState::default());
            let path = directory.join("opencareeros.db");
            let db = career_core::open(&path)?;
            let skills_dir = directory.join("skills");
            std::fs::create_dir_all(&skills_dir)?;
            let templates_dir = directory.join("templates");
            std::fs::create_dir_all(&templates_dir)?;
            app.manage(DbState {
                db: std::sync::Arc::new(Mutex::new(db)),
                path,
                templates_dir,
                skills_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ai::ai_providers,
            ai::ai_settings_get,
            ai::ai_settings_save,
            ai::ai_key_set,
            ai::ai_key_clear,
            ai::ai_models,
            ai::ai_test,
            ai::ai_context_preview,
            ai::ai_chat,
            agent::agent_send,
            agent::agent_decide,
            agent::agent_cancel,
            agent::agent_actions,
            agent::agent_undo,
            app_info,
            kb_list,
            kb_create,
            kb_update,
            kb_delete,
            link_position_skill,
            position_skill_links,
            set_position_skills,
            profile_get,
            profile_upsert,
            inbox_list,
            inbox_approve,
            inbox_reject,
            cv_claims_list,
            cv_claim_decide,
            cv_list,
            cv_create,
            cv_duplicate,
            cv_update,
            cv_delete,
            cv_items,
            cv_item_add,
            cv_item_update,
            cv_item_set_override,
            cv_item_delete,
            cv_resolve,
            application_snapshot,
            template_list,
            memory_list,
            memory_update,
            memory_delete,
            memory_clear,
            playbooks_list,
            skill_approve,
            skill_reject,
            cv_preview,
            cv_export_pdf,
            backup_export,
            backup_import,
            backup_archive_export,
            backup_archive_import,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenCareerOS");
}

#[tauri::command]
fn inbox_list(state: State<'_, DbState>) -> Result<Vec<career_core::InboxItem>, String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .inbox_list()
        .map_err(|_| "Could not read Inbox".into())
}
#[tauri::command]
fn inbox_approve(state: State<'_, DbState>, kind: String, id: String) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .inbox_decide(&kind, &id, true)
        .map_err(|_| "Could not approve draft".into())
}
#[tauri::command]
fn inbox_reject(state: State<'_, DbState>, kind: String, id: String) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .inbox_decide(&kind, &id, false)
        .map_err(|_| "Could not reject draft".into())
}
#[tauri::command]
fn cv_claims_list(
    state: State<'_, DbState>,
    cv_id: String,
) -> Result<Vec<career_core::CvClaim>, String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .cv_claims_list(&cv_id)
        .map_err(|_| "Could not read claims".into())
}
#[tauri::command]
fn cv_claim_decide(
    state: State<'_, DbState>,
    claim_id: String,
    accept: bool,
    edited_text: Option<String>,
) -> Result<career_core::CvClaim, String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .cv_claim_decide(&claim_id, accept, edited_text.as_deref())
        .map_err(|_| {
            "Could not decide claim: text must be supported by existing verified evidence".into()
        })
}

#[tauri::command]
fn memory_list(state: State<'_, DbState>) -> Result<Vec<career_core::memory::MemoryEntry>, String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .memory_list()
        .map_err(|_| "Could not read memory".into())
}
#[tauri::command]
fn memory_update(state: State<'_, DbState>, id: String, text: String) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .memory_update(&id, &text)
        .map_err(|_| "Could not update memory: 1?500 characters, 2,000 per kind".into())
}
#[tauri::command]
fn memory_delete(state: State<'_, DbState>, id: String) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .memory_delete(&id)
        .map_err(|_| "Could not delete memory".into())
}
#[tauri::command]
fn memory_clear(state: State<'_, DbState>) -> Result<(), String> {
    state
        .db
        .lock()
        .map_err(|_| "Database unavailable")?
        .memory_clear()
        .map_err(|_| "Could not clear memory".into())
}
#[tauri::command]
fn playbooks_list(state: State<'_, DbState>) -> career_tools::PlaybooksList {
    career_tools::playbooks_list(&state.skills_dir)
}
#[tauri::command]
fn skill_approve(state: State<'_, DbState>, name: String) -> Result<(), String> {
    career_tools::skill_decide(&state.skills_dir, &name, true)
        .map_err(|_| "Could not approve skill: check filename, front matter and tools".into())
}
#[tauri::command]
fn skill_reject(state: State<'_, DbState>, name: String) -> Result<(), String> {
    career_tools::skill_decide(&state.skills_dir, &name, false)
        .map_err(|_| "Could not reject skill".into())
}
