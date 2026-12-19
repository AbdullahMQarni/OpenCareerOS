use std::collections::{HashMap, HashSet};

use rusqlite::{types::Value, ToSql};

use crate::db::Db;
use crate::error::{Error, Result};
use crate::util::now_rfc3339_utc;

pub const EXPORT_FORMAT: &str = "opencareeros-backup";

/// Row counts inserted per table during `import_json`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ImportReport {
    pub counts: HashMap<String, usize>,
}

const ALL_TABLES: &[&str] = &[
    "profile",
    "contacts",
    "positions",
    "education",
    "skills",
    "languages",
    "projects",
    "certificates",
    "achievements",
    "position_skills",
    "project_skills",
    "cv_versions",
    "cv_items",
    "applications",
    "assistant_memory",
    "agent_actions",
    "cv_claims",
];

/// Child tables first (respect foreign keys).
const DELETE_TABLE_ORDER: &[&str] = &[
    "cv_claims",
    "assistant_memory",
    "agent_actions",
    "cv_items",
    "applications",
    "position_skills",
    "project_skills",
    "achievements",
    "projects",
    "cv_versions",
    "positions",
    "skills",
    "education",
    "languages",
    "certificates",
    "contacts",
    "profile",
];

/// Parent tables first (respect foreign keys).
const INSERT_TABLE_ORDER: &[&str] = ALL_TABLES;

fn is_known_table(name: &str) -> bool {
    ALL_TABLES.contains(&name)
}

fn table_columns(conn: &rusqlite::Connection, table: &str) -> Result<HashSet<String>> {
    if !is_known_table(table) {
        return Err(Error::InvalidInput(format!("unknown table: {table}")));
    }
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({table})"))?;
    let rows = stmt.query_map([], |row| row.get::<_, String>(1))?;
    let mut cols = HashSet::new();
    for name in rows {
        cols.insert(name?);
    }
    Ok(cols)
}

fn sqlite_value_to_json(v: Value) -> serde_json::Value {
    match v {
        Value::Null => serde_json::Value::Null,
        Value::Integer(i) => serde_json::json!(i),
        Value::Real(f) => serde_json::json!(f),
        Value::Text(s) => serde_json::Value::String(s),
        Value::Blob(b) => serde_json::Value::String(String::from_utf8_lossy(&b).into_owned()),
    }
}

fn json_to_sqlite_value(v: &serde_json::Value) -> Result<Value> {
    match v {
        serde_json::Value::Null => Ok(Value::Null),
        serde_json::Value::Bool(b) => Ok(Value::Integer(if *b { 1 } else { 0 })),
        serde_json::Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(Value::Integer(i))
            } else if let Some(f) = n.as_f64() {
                Ok(Value::Real(f))
            } else {
                Err(Error::InvalidInput("invalid JSON number for SQLite".into()))
            }
        }
        serde_json::Value::String(s) => Ok(Value::Text(s.clone())),
        _ => Err(Error::InvalidInput(
            "backup row values must be null, bool, number, or string".into(),
        )),
    }
}

fn schema_user_version(conn: &rusqlite::Connection) -> Result<i64> {
    let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    Ok(version)
}

impl Db {
    pub fn export_json(&self) -> Result<serde_json::Value> {
        let schema_version = schema_user_version(&self.conn)?;
        let mut tables_obj = serde_json::Map::new();

        for table in ALL_TABLES {
            let sql = format!("SELECT * FROM {table}");
            let mut stmt = self.conn.prepare(&sql)?;
            let col_names: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();
            let rows = stmt.query_map([], |row| {
                let mut map = serde_json::Map::new();
                for (i, name) in col_names.iter().enumerate() {
                    let val: Value = row.get(i)?;
                    map.insert(name.clone(), sqlite_value_to_json(val));
                }
                Ok(serde_json::Value::Object(map))
            })?;
            let mut arr = Vec::new();
            for r in rows {
                arr.push(r?);
            }
            tables_obj.insert(table.to_string(), serde_json::Value::Array(arr));
        }

        Ok(serde_json::json!({
            "format": EXPORT_FORMAT,
            "schema_version": schema_version,
            "exported_at": now_rfc3339_utc(),
            "tables": tables_obj,
        }))
    }

    pub fn import_json(&self, v: &serde_json::Value) -> Result<ImportReport> {
        let obj = v
            .as_object()
            .ok_or_else(|| Error::InvalidInput("backup must be a JSON object".into()))?;

        let format = obj
            .get("format")
            .and_then(|f| f.as_str())
            .ok_or_else(|| Error::InvalidInput("backup missing format".into()))?;
        if format != EXPORT_FORMAT {
            return Err(Error::InvalidBackupFormat {
                expected: EXPORT_FORMAT.to_string(),
            });
        }

        let backup_version = obj
            .get("schema_version")
            .and_then(|s| s.as_i64())
            .ok_or_else(|| Error::InvalidInput("backup missing schema_version".into()))?;
        let current_version = schema_user_version(&self.conn)?;
        if backup_version > current_version {
            return Err(Error::UnsupportedBackupSchemaVersion {
                backup_version,
                current_version,
            });
        }

        let tables_val = obj
            .get("tables")
            .ok_or_else(|| Error::InvalidInput("backup missing tables".into()))?;
        let tables_obj = tables_val
            .as_object()
            .ok_or_else(|| Error::InvalidInput("backup tables must be an object".into()))?;

        for key in tables_obj.keys() {
            if !is_known_table(key) {
                return Err(Error::InvalidInput(format!(
                    "unknown table in backup: {key}"
                )));
            }
        }

        let mut report = ImportReport::default();
        let tx = self.conn.unchecked_transaction()?;

        for table in DELETE_TABLE_ORDER {
            tx.execute(&format!("DELETE FROM {table}"), [])?;
        }

        for table in INSERT_TABLE_ORDER {
            let Some(rows) = tables_obj.get(*table) else {
                report.counts.insert(table.to_string(), 0);
                continue;
            };
            let arr = rows
                .as_array()
                .ok_or_else(|| Error::InvalidInput(format!("table {table} must be an array")))?;
            let allowed_cols = table_columns(&tx, table)?;
            let mut inserted = 0usize;
            for row_val in arr {
                let row_obj = row_val.as_object().ok_or_else(|| {
                    Error::InvalidInput(format!("row in {table} must be an object"))
                })?;
                let mut col_names: Vec<String> = Vec::new();
                let mut values: Vec<Value> = Vec::new();
                for (key, jval) in row_obj {
                    if !allowed_cols.contains(key) {
                        return Err(Error::InvalidInput(format!(
                            "unknown column {key} for table {table}"
                        )));
                    }
                    col_names.push(key.clone());
                    values.push(json_to_sqlite_value(jval)?);
                }
                if col_names.is_empty() {
                    return Err(Error::InvalidInput(format!("empty row in table {table}")));
                }
                let placeholders: Vec<String> =
                    (1..=col_names.len()).map(|i| format!("?{i}")).collect();
                let sql = format!(
                    "INSERT INTO {table} ({}) VALUES ({})",
                    col_names.join(", "),
                    placeholders.join(", ")
                );
                let params: Vec<&dyn ToSql> = values.iter().map(|v| v as &dyn ToSql).collect();
                tx.execute(&sql, params.as_slice())?;
                inserted += 1;
            }
            report.counts.insert(table.to_string(), inserted);
        }

        // Item triggers bump parent revisions during import; restore the recorded values last.
        if let Some(rows) = tables_obj
            .get("cv_versions")
            .and_then(serde_json::Value::as_array)
        {
            for row in rows {
                tx.execute(
                    "UPDATE cv_versions SET revision=-1 WHERE id=?1",
                    [row["id"].as_str().unwrap_or("")],
                )?;
                tx.execute(
                    "UPDATE cv_versions SET revision=?2 WHERE id=?1",
                    rusqlite::params![
                        row["id"].as_str().unwrap_or(""),
                        row["revision"].as_i64().unwrap_or(1)
                    ],
                )?;
            }
        }
        tx.commit()?;
        Ok(report)
    }
}
