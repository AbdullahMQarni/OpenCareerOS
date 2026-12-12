use std::path::PathBuf;
use std::sync::Mutex;

use career_core::{Db, NewPosition, Position};
use serde::Serialize;
use tauri::{Manager, State};

struct DbState {
    db: Mutex<Db>,
    path: PathBuf,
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
fn list_positions(state: State<'_, DbState>) -> Result<Vec<Position>, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .list_positions()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn create_position(state: State<'_, DbState>, input: NewPosition) -> Result<Position, String> {
    state
        .db
        .lock()
        .map_err(|e| e.to_string())?
        .create_position(&input)
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let directory = app.path().app_data_dir()?;
            std::fs::create_dir_all(&directory)?;
            let path = directory.join("opencareeros.db");
            let db = career_core::open(&path)?;
            app.manage(DbState {
                db: Mutex::new(db),
                path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            list_positions,
            create_position
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenCareerOS");
}
