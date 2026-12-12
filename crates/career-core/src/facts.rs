use rusqlite::{params, Connection, OptionalExtension};

use crate::error::{Error, Result};
use crate::models::{Achievement, Position, Skill};
use crate::rows::{row_achievement, row_position, row_skill};

pub(crate) fn fact_exists(conn: &Connection, fact_type: &str, fact_id: &str) -> Result<bool> {
    let table = fact_table_name(fact_type)?;
    let sql = format!("SELECT 1 FROM {table} WHERE id = ?1 AND deleted_at IS NULL LIMIT 1");
    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt.query(params![fact_id])?;
    Ok(rows.next()?.is_some())
}

fn fact_table_name(fact_type: &str) -> Result<&'static str> {
    match fact_type {
        "profile" => Ok("profile"),
        "contacts" => Ok("contacts"),
        "positions" => Ok("positions"),
        "education" => Ok("education"),
        "skills" => Ok("skills"),
        "languages" => Ok("languages"),
        "projects" => Ok("projects"),
        "certificates" => Ok("certificates"),
        "achievements" => Ok("achievements"),
        _ => Err(Error::InvalidInput(format!(
            "unknown fact_type: {fact_type}"
        ))),
    }
}

pub(crate) fn load_fact_json(
    conn: &Connection,
    fact_type: &str,
    fact_id: &str,
) -> Result<Option<serde_json::Value>> {
    if !fact_exists(conn, fact_type, fact_id)? {
        return Ok(None);
    }
    let value = match fact_type {
        "positions" => {
            let row = get_position_conn(conn, fact_id)?;
            serde_json::to_value(row)?
        }
        "skills" => {
            let row = get_skill_conn(conn, fact_id)?;
            serde_json::to_value(row)?
        }
        "achievements" => {
            let row = get_achievement_conn(conn, fact_id)?;
            serde_json::to_value(row)?
        }
        "profile" | "contacts" | "education" | "languages" | "projects" | "certificates" => {
            load_generic_fact_json(conn, fact_type, fact_id)?
        }
        _ => {
            return Err(Error::InvalidInput(format!(
                "unknown fact_type: {fact_type}"
            )));
        }
    };
    Ok(Some(value))
}

fn get_position_conn(conn: &Connection, id: &str) -> Result<Position> {
    conn.query_row(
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

fn get_skill_conn(conn: &Connection, id: &str) -> Result<Skill> {
    conn.query_row(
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

fn get_achievement_conn(conn: &Connection, id: &str) -> Result<Achievement> {
    conn.query_row(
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

fn load_generic_fact_json(
    conn: &Connection,
    fact_type: &str,
    fact_id: &str,
) -> Result<serde_json::Value> {
    let table = fact_table_name(fact_type)?;
    let sql = format!("SELECT * FROM {table} WHERE id = ?1 AND deleted_at IS NULL");
    let mut stmt = conn.prepare(&sql)?;
    let col_names: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();
    let mut rows = stmt.query(params![fact_id])?;
    let entity = fact_table_name(fact_type)?;
    let row = rows.next()?.ok_or_else(|| Error::NotFound {
        entity,
        id: fact_id.to_string(),
    })?;
    let mut map = serde_json::Map::new();
    for (i, name) in col_names.iter().enumerate() {
        let val: rusqlite::types::Value = row.get(i)?;
        map.insert(name.clone(), sqlite_value_to_json(val));
    }
    Ok(serde_json::Value::Object(map))
}

fn sqlite_value_to_json(v: rusqlite::types::Value) -> serde_json::Value {
    match v {
        rusqlite::types::Value::Null => serde_json::Value::Null,
        rusqlite::types::Value::Integer(i) => serde_json::json!(i),
        rusqlite::types::Value::Real(f) => serde_json::json!(f),
        rusqlite::types::Value::Text(s) => serde_json::Value::String(s),
        rusqlite::types::Value::Blob(b) => {
            serde_json::Value::String(String::from_utf8_lossy(&b).into_owned())
        }
    }
}

/// Merge `patch` into `base` (JSON Merge Patch style for objects; patch wins on conflict).
pub fn json_merge(base: &mut serde_json::Value, patch: &serde_json::Value) {
    match (base, patch) {
        (serde_json::Value::Object(base_map), serde_json::Value::Object(patch_map)) => {
            for (k, v) in patch_map {
                if k == "hidden_bullets" {
                    base_map.insert(k.clone(), v.clone());
                    continue;
                }
                match base_map.get_mut(k) {
                    Some(existing) if existing.is_object() && v.is_object() => {
                        json_merge(existing, v);
                    }
                    Some(slot) => *slot = v.clone(),
                    None => {
                        base_map.insert(k.clone(), v.clone());
                    }
                }
            }
        }
        (base_slot, patch_val) => {
            *base_slot = patch_val.clone();
        }
    }
}
