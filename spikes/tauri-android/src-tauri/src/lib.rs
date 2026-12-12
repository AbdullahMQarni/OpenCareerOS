use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, params};
use rusqlite_migration::{M, Migrations};
use serde::Serialize;
use tauri::{Manager, State};

struct DbState(Mutex<Connection>);

#[derive(Serialize)]
struct Fact {
    id: String,
    kind: String,
    body: String,
}

#[tauri::command]
fn add_fact(state: State<'_, DbState>, body: String) -> Result<String, String> {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let id = format!("fact-{nanos}");
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO facts (id, kind, body) VALUES (?1, ?2, ?3)",
        params![id, "note", body],
    )
    .map_err(|e| e.to_string())?;
    Ok(id)
}

#[tauri::command]
fn list_facts(state: State<'_, DbState>) -> Result<Vec<Fact>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, kind, body FROM facts ORDER BY rowid DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Fact {
                id: row.get(0)?,
                kind: row.get(1)?,
                body: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_data_dir)?;
            let db_path = app_data_dir.join("spike.db");

            let mut conn = Connection::open(db_path)?;
            conn.execute_batch("PRAGMA foreign_keys = ON;")?;

            let migrations = Migrations::new(vec![M::up(
                "CREATE TABLE facts (id TEXT PRIMARY KEY, kind TEXT, body TEXT);
                 CREATE TABLE cv_items (id TEXT PRIMARY KEY, fact_id TEXT REFERENCES facts(id), overrides_json TEXT);",
            )]);
            migrations.to_latest(&mut conn)?;

            app.manage(DbState(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![add_fact, list_facts])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
