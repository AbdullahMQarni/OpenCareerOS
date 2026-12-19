//! Atomic agent receipts and optimistic application edits.
use crate::util::{new_id, now_rfc3339_utc};
use crate::{Db, Result};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AgentAction {
    pub id: String,
    pub at: String,
    pub tool: String,
    pub label: String,
    pub summary: String,
    pub args_json: String,
    pub result_json: String,
    pub undo_json: Option<String>,
    pub source: String,
    pub undone_at: Option<String>,
}
impl AgentAction {
    pub fn new(
        tool: &str,
        label: &str,
        summary: &str,
        args: &serde_json::Value,
        result: &serde_json::Value,
        undo: Option<&serde_json::Value>,
    ) -> Self {
        Self {
            id: new_id(),
            at: now_rfc3339_utc(),
            tool: tool.into(),
            label: label.into(),
            summary: summary.into(),
            args_json: args.to_string(),
            result_json: result.to_string(),
            undo_json: undo.map(ToString::to_string),
            source: "app-agent".into(),
            undone_at: None,
        }
    }
}
fn row_action(r: &rusqlite::Row<'_>) -> rusqlite::Result<AgentAction> {
    Ok(AgentAction {
        id: r.get("id")?,
        at: r.get("at")?,
        tool: r.get("tool")?,
        label: r.get("label")?,
        summary: r.get("summary")?,
        args_json: r.get("args_json")?,
        result_json: r.get("result_json")?,
        undo_json: r.get("undo_json")?,
        source: r.get("source")?,
        undone_at: r.get("undone_at")?,
    })
}
impl Db {
    /// Rolls back both the domain mutation and receipt if either fails.
    pub fn agent_transaction<T, E: From<crate::Error>>(
        &self,
        run: impl FnOnce(&Self) -> std::result::Result<T, E>,
    ) -> std::result::Result<T, E> {
        let tx = self
            .conn
            .unchecked_transaction()
            .map_err(crate::Error::from)?;
        let value = run(self)?;
        tx.commit().map_err(crate::Error::from)?;
        Ok(value)
    }
    pub fn update_application_if_revision(
        &self,
        id: &str,
        revision: i64,
        status: &str,
        notes: &str,
    ) -> Result<bool> {
        Ok(self.conn.execute("UPDATE applications SET status=?3, notes=?4, revision=revision+1, updated_at=?5 WHERE id=?1 AND revision=?2 AND deleted_at IS NULL", params![id, revision, status, notes, now_rfc3339_utc()])? == 1)
    }
    pub fn delete_application_if_revision(&self, id: &str, revision: i64) -> Result<bool> {
        Ok(self.conn.execute(
            "UPDATE applications SET deleted_at=?3, updated_at=?3, revision=revision+1 WHERE id=?1 AND revision=?2 AND deleted_at IS NULL",
            params![id, revision, now_rfc3339_utc()],
        )? == 1)
    }
    pub fn record_agent_action(&self, a: &AgentAction) -> Result<()> {
        self.conn.execute("INSERT INTO agent_actions(id,at,tool,label,summary,args_json,result_json,undo_json,source,undone_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)", params![a.id,a.at,a.tool,a.label,a.summary,a.args_json,a.result_json,a.undo_json,a.source,a.undone_at])?;
        Ok(())
    }
    pub fn list_agent_actions(&self, limit: usize) -> Result<Vec<AgentAction>> {
        let mut stmt = self
            .conn
            .prepare("SELECT * FROM agent_actions ORDER BY at DESC, rowid DESC LIMIT ?1")?;
        let rows = stmt.query_map([limit.min(500) as i64], row_action)?;
        Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
    }
    pub fn get_agent_action(&self, id: &str) -> Result<Option<AgentAction>> {
        Ok(self
            .conn
            .query_row("SELECT * FROM agent_actions WHERE id=?1", [id], row_action)
            .optional()?)
    }
    pub fn mark_agent_action_undone(&self, id: &str) -> Result<()> {
        self.conn.execute(
            "UPDATE agent_actions SET undone_at=?2 WHERE id=?1 AND undone_at IS NULL",
            params![id, now_rfc3339_utc()],
        )?;
        Ok(())
    }
}
