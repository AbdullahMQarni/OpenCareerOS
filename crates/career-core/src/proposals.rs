//! Draft facts and evidence-backed CV claims. Validation is pure; evidence loading is separate.
use crate::{
    util::{new_id, now_rfc3339_utc},
    *,
};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const FACT_KINDS: &[&str] = &[
    "position",
    "achievement",
    "skill",
    "project",
    "education",
    "certificate",
    "language",
];
pub fn fact_table(kind: &str) -> Result<&'static str> {
    match kind {
        "position" | "positions" => Ok("positions"),
        "achievement" | "achievements" => Ok("achievements"),
        "skill" | "skills" => Ok("skills"),
        "project" | "projects" => Ok("projects"),
        "education" => Ok("education"),
        "certificate" | "certificates" => Ok("certificates"),
        "language" | "languages" => Ok("languages"),
        _ => Err(Error::InvalidInput("Unknown fact kind".into())),
    }
}
pub fn fact_title(v: &Value) -> String {
    ["title", "text", "name", "institution"]
        .iter()
        .find_map(|k| v[k].as_str())
        .unwrap_or("")
        .into()
}
fn fact_text(v: &Value) -> String {
    [
        "title",
        "organization",
        "text",
        "metric",
        "name",
        "category",
        "level",
        "description",
        "institution",
        "degree",
        "field",
        "issuer",
        "start_date",
        "end_date",
        "issued_on",
        "expires_on",
        "proficiency",
    ]
    .iter()
    .filter_map(|k| v[k].as_str())
    .collect::<Vec<_>>()
    .join(" ")
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct InboxItem {
    pub kind: String,
    pub id: String,
    pub title: String,
    pub detail: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub created_at: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Evidence {
    pub kind: String,
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub revision: i64,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct ClaimChecks {
    pub ok: bool,
    pub unsupported: Vec<String>,
    pub evidence_ok: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CvClaim {
    pub id: String,
    pub item_kind: String,
    pub item_id: String,
    pub item_title: String,
    pub text: String,
    pub evidence: Vec<Evidence>,
    pub status: String,
    pub checks: ClaimChecks,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ClaimInput {
    pub item_kind: String,
    pub item_id: String,
    pub text: String,
    pub evidence: Vec<Evidence>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DraftItem {
    pub kind: String,
    pub id: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CvDraftInput {
    pub name: String,
    pub language: String,
    pub base_cv_id: Option<String>,
    pub application_id: Option<String>,
    pub items: Vec<DraftItem>,
    pub claims: Vec<ClaimInput>,
}

fn normalized(s: &str) -> String {
    let value: String = s
        .chars()
        .map(|c| match c {
            '٠'..='٩' => char::from_u32('0' as u32 + c as u32 - '٠' as u32).unwrap(),
            '٪' => '%',
            '٫' => '.',
            '٬' => ',',
            _ => c,
        })
        .collect();
    let mut result = String::new();
    for c in value.chars() {
        if c == '%' {
            while result.ends_with(char::is_whitespace) {
                result.pop();
            }
        }
        result.push(c);
    }
    result
}
fn tokens(s: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut token = String::new();
    let chars: Vec<char> = s.chars().collect();
    for (i, &c) in chars.iter().enumerate() {
        let numeric_punctuation = matches!(c, '.' | ',')
            && token.chars().last().is_some_and(|c| c.is_ascii_digit())
            && chars.get(i + 1).is_some_and(|c| c.is_ascii_digit());
        let numeric_sign = matches!(c, '-' | '+')
            && token.is_empty()
            && chars.get(i + 1).is_some_and(|c| c.is_ascii_digit());
        if c.is_alphanumeric() || c == '%' || numeric_punctuation || numeric_sign {
            token.push(c);
        } else if !token.is_empty() {
            out.push(std::mem::take(&mut token));
        }
    }
    if !token.is_empty() {
        out.push(token)
    }
    out
}
/// Lexical support check. Arabic names are checked only against known KB entities.
/// Evidence entries are None for missing/deleted/draft facts. No database or clock access.
pub fn validate_claim(text: &str, evidence: &[Option<String>]) -> ClaimChecks {
    validate_claim_with_entities(text, evidence, &[])
}
fn entity_normalized(s: &str) -> String {
    normalized(s)
        .chars()
        .filter(|c| !matches!(c, '\u{0610}'..='\u{061a}' | '\u{064b}'..='\u{065f}' | '\u{0670}' | '\u{06d6}'..='\u{06ed}' | '\u{0640}'))
        .map(|c| match c {
            'أ' | 'إ' | 'آ' | 'ٱ' => 'ا',
            'ى' | 'ئ' => 'ي',
            'ة' => 'ه',
            _ => c,
        })
        .collect()
}
fn phrase(s: &str) -> String {
    format!(
        " {} ",
        tokens(&entity_normalized(s)).join(" ").to_lowercase()
    )
}
fn validate_claim_with_entities(
    text: &str,
    evidence: &[Option<String>],
    entities: &[String],
) -> ClaimChecks {
    let evidence_ok = !evidence.is_empty() && evidence.iter().all(Option::is_some);
    let body = normalized(
        &evidence
            .iter()
            .filter_map(|s| s.as_deref())
            .collect::<Vec<_>>()
            .join(" "),
    );
    let supported = tokens(&body);
    let common = "a an the i we at by for from in of on to with and or as increased reduced improved delivered led managed built developed achieved grew saved worked using implemented revenue costs sales efficiency team project year years percent خلال في من إلى على عن مع و أو تم عمل عملت قمت زيادة زادت خفض خفضت تحسين حسنت طورت تطوير حققت بنسبة نسبة عام سنة سنوات لدى";
    let mut unsupported = Vec::new();
    for token in tokens(&normalized(text)) {
        let lower = token.to_lowercase();
        let important =
            token.chars().any(|c| c.is_ascii_digit()) || token.chars().any(char::is_uppercase);
        if important
            && !common.split_whitespace().any(|s| s == lower)
            && !supported.iter().any(|s| s.to_lowercase() == lower)
            && !unsupported.contains(&token)
        {
            unsupported.push(token)
        }
    }
    let claim = phrase(text);
    let cited = phrase(&body);
    for entity in entities {
        if !entity
            .chars()
            .any(|c| ('\u{0600}'..='\u{06ff}').contains(&c))
        {
            continue;
        }
        let name = phrase(entity);
        if name.trim().is_empty() {
            continue;
        }
        if claim.contains(&name) && !cited.contains(&name) && !unsupported.contains(entity) {
            unsupported.push(entity.clone());
        }
    }
    ClaimChecks {
        ok: !text.trim().is_empty() && evidence_ok && unsupported.is_empty(),
        unsupported,
        evidence_ok,
    }
}
impl Db {
    pub fn fact(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        crate::facts::load_fact_json(&self.conn, fact_table(kind)?, id)
    }
    pub fn verified_fact(&self, kind: &str, id: &str) -> Result<Value> {
        self.fact(kind, id)?
            .filter(|v| v["status"] == "verified")
            .ok_or_else(|| {
                Error::InvalidInput("Evidence must reference an existing verified fact".into())
            })
    }
    pub fn inbox_list(&self) -> Result<Vec<InboxItem>> {
        let mut out = Vec::new();
        for kind in FACT_KINDS {
            let mut stmt=self.conn.prepare(&format!("SELECT id FROM {} WHERE status='draft' AND deleted_at IS NULL ORDER BY created_at,id",fact_table(kind)?))?;
            let ids = stmt
                .query_map([], |r| r.get::<_, String>(0))?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            for id in ids {
                let v = self.fact(kind, &id)?.unwrap();
                out.push(InboxItem {
                    kind: (*kind).into(),
                    id,
                    title: fact_title(&v),
                    detail: fact_text(&v),
                    source: v["source"].as_str().unwrap_or("").into(),
                    source_detail: v["source_detail"].as_str().map(str::to_owned),
                    created_at: v["created_at"].as_str().unwrap_or("").into(),
                })
            }
        }
        Ok(out)
    }
    pub fn inbox_decide(&self, kind: &str, id: &str, approve: bool) -> Result<()> {
        let assignment = if approve {
            "status='verified'"
        } else {
            "deleted_at=?2"
        };
        let n=self.conn.execute(&format!("UPDATE {} SET {assignment}, updated_at=?2 WHERE id=?1 AND status='draft' AND deleted_at IS NULL",fact_table(kind)?),params![id,now_rfc3339_utc()])?;
        if n != 1 {
            return Err(Error::InvalidInput("Draft unavailable".into()));
        }
        Ok(())
    }
    pub fn propose_fact(&self, kind: &str, fields: Value) -> Result<Value> {
        let id = match kind {
            "position" => self.create_position(&serde_json::from_value(fields)?)?.id,
            "achievement" => {
                self.create_achievement(&serde_json::from_value(fields)?)?
                    .id
            }
            "skill" => self.create_skill(&serde_json::from_value(fields)?)?.id,
            "project" => self.create_project(&serde_json::from_value(fields)?)?.id,
            "education" => self.create_education(&serde_json::from_value(fields)?)?.id,
            "certificate" => {
                self.create_certificate(&serde_json::from_value(fields)?)?
                    .id
            }
            "language" => self.create_language(&serde_json::from_value(fields)?)?.id,
            _ => return Err(Error::InvalidInput("Unknown fact kind".into())),
        };
        self.conn.execute(
            &format!(
                "UPDATE {} SET status='draft',source='agent:app',source_detail=?2 WHERE id=?1",
                fact_table(kind)?
            ),
            params![id, format!("from chat {}", now_rfc3339_utc())],
        )?;
        Ok(self.fact(kind, &id)?.unwrap())
    }
    pub fn delete_proposal_if_revision(&self, kind: &str, id: &str, revision: i64) -> Result<bool> {
        // Soft deletion preserves foreign-key references and any later user work.
        Ok(self.conn.execute(&format!("UPDATE {} SET deleted_at=?3 WHERE id=?1 AND revision=?2 AND status='draft' AND deleted_at IS NULL",fact_table(kind)?),params![id,revision,now_rfc3339_utc()])?==1)
    }
    fn check_evidence(
        &self,
        text: &str,
        evidence: &mut [Evidence],
        refresh: bool,
    ) -> Result<ClaimChecks> {
        let mut sources = Vec::new();
        for e in evidence {
            let fact = self.fact(&e.kind, &e.id)?;
            let valid = fact.filter(|v| {
                v["status"] == "verified" && (refresh || v["revision"].as_i64() == Some(e.revision))
            });
            sources.push(valid.as_ref().map(fact_text));
            if let Some(v) = valid {
                e.title = fact_title(&v);
                e.revision = v["revision"].as_i64().unwrap_or(1);
            }
        }
        let mut entities = Vec::new();
        for (table, field) in [
            ("positions", "organization"),
            ("education", "institution"),
            ("certificates", "issuer"),
            ("applications", "company"),
            ("projects", "name"),
        ] {
            let mut stmt = self.conn.prepare(&format!(
                "SELECT DISTINCT {field} FROM {table} WHERE deleted_at IS NULL"
            ))?;
            let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
            for row in rows {
                entities.push(row?);
            }
        }
        Ok(validate_claim_with_entities(text, &sources, &entities))
    }
    pub fn create_cv_draft(&self, input: &CvDraftInput) -> Result<CvVersion> {
        let base = input
            .base_cv_id
            .as_deref()
            .map(|id| self.get_cv_version(id))
            .transpose()?;
        if let Some(id) = &input.application_id {
            self.get_application(id)?;
        }
        for item in &input.items {
            self.verified_fact(&item.kind, &item.id)?;
        }
        let cv = self.create_cv_version(&NewCvVersion {
            name: input.name.clone(),
            language: input.language.clone(),
            template_id: base.as_ref().map(|b| b.template_id.clone()),
            section_order: base
                .as_ref()
                .map(|b| serde_json::from_str(&b.section_order))
                .transpose()?,
            preserve_diacritics: base.as_ref().map(|b| b.preserve_diacritics),
            layout: base
                .as_ref()
                .map(|b| serde_json::from_str(&b.layout_json))
                .transpose()?,
        })?;
        self.conn.execute(
            "UPDATE cv_versions SET origin='agent' WHERE id=?1",
            [&cv.id],
        )?;
        for (i, item) in input.items.iter().enumerate() {
            self.add_cv_item(&cv.id, fact_table(&item.kind)?, &item.id, i as i32)?;
        }
        for claim in &input.claims {
            let kind = fact_table(&claim.item_kind)?;
            if !input
                .items
                .iter()
                .any(|i| fact_table(&i.kind).ok() == Some(kind) && i.id == claim.item_id)
            {
                return Err(Error::InvalidInput(
                    "Claim target must belong to the CV".into(),
                ));
            }
            let mut evidence = claim.evidence.clone();
            let checks = self.check_evidence(&claim.text, &mut evidence, true)?;
            self.conn.execute("INSERT INTO cv_claims(id,cv_id,item_kind,item_id,text,evidence_json,status,checks_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,'pending',?7,?8)",params![new_id(),cv.id,kind,claim.item_id,claim.text,serde_json::to_string(&evidence)?,serde_json::to_string(&checks)?,now_rfc3339_utc()])?;
        }
        if let Some(id) = &input.application_id {
            self.link_cv_to_application(id, &cv.id, None)?;
        }
        self.get_cv_version(&cv.id)
    }
    pub fn cv_claims_list(&self, cv_id: &str) -> Result<Vec<CvClaim>> {
        self.get_cv_version(cv_id)?;
        let mut stmt=self.conn.prepare("SELECT id,item_kind,item_id,text,evidence_json,status,checks_json FROM cv_claims WHERE cv_id=?1 ORDER BY created_at,id")?;
        let rows = stmt.query_map([cv_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, String>(6)?,
            ))
        })?;
        let mut out = Vec::new();
        for r in rows {
            let (id, item_kind, item_id, text, e, status, _checks) = r?;
            let mut evidence: Vec<Evidence> = serde_json::from_str(&e)?;
            let checks = self.check_evidence(&text, &mut evidence, false)?;
            let item_title = self
                .fact(&item_kind, &item_id)?
                .as_ref()
                .map(fact_title)
                .unwrap_or_default();
            out.push(CvClaim {
                id,
                item_kind,
                item_id,
                item_title,
                text,
                evidence,
                status,
                checks,
            });
        }
        Ok(out)
    }
    pub fn cv_claim_decide(&self, id: &str, accept: bool, edited: Option<&str>) -> Result<CvClaim> {
        let tx = self.conn.unchecked_transaction()?;
        let cv_id: String =
            self.conn
                .query_row("SELECT cv_id FROM cv_claims WHERE id=?1", [id], |r| {
                    r.get(0)
                })?;
        let mut claim = self
            .cv_claims_list(&cv_id)?
            .into_iter()
            .find(|c| c.id == id)
            .ok_or_else(|| Error::InvalidInput("Claim unavailable".into()))?;
        if let Some(text) = edited {
            if text.trim().is_empty() || text.chars().count() > 2000 {
                return Err(Error::InvalidInput("Invalid claim text".into()));
            }
            claim.text = text.into();
        }
        claim.checks = self.check_evidence(&claim.text, &mut claim.evidence, true)?;
        if accept {
            self.verified_fact(&claim.item_kind, &claim.item_id)?;
        }
        if accept && !claim.checks.ok {
            return Err(Error::InvalidInput(
                "Claim has unsupported text or unavailable evidence".into(),
            ));
        }
        claim.status = if accept { "accepted" } else { "rejected" }.into();
        // At most one accepted override for an item. Decisions are user actions, never agent receipts.
        if accept {
            self.conn.execute("UPDATE cv_claims SET status='rejected',decided_at=?4 WHERE cv_id=?1 AND item_kind=?2 AND item_id=?3 AND status='accepted'",params![cv_id,claim.item_kind,claim.item_id,now_rfc3339_utc()])?;
        }
        self.conn.execute("UPDATE cv_claims SET text=?2,evidence_json=?3,status=?4,checks_json=?5,decided_at=?6 WHERE id=?1",params![id,claim.text,serde_json::to_string(&claim.evidence)?,claim.status,serde_json::to_string(&claim.checks)?,now_rfc3339_utc()])?;
        tx.commit()?;
        Ok(claim)
    }
    pub(crate) fn apply_accepted_claim(
        &self,
        cv: &str,
        kind: &str,
        id: &str,
        data: &mut Value,
    ) -> Result<()> {
        for claim in self.cv_claims_list(cv)?.into_iter().filter(|c| {
            c.item_kind == kind && c.item_id == id && c.status == "accepted" && c.checks.ok
        }) {
            let field = match kind {
                "achievements" => "text",
                "skills" | "languages" | "certificates" => "name",
                _ => "description",
            };
            data[field] = json!(claim.text);
        }
        Ok(())
    }
    pub fn link_cv_to_application(
        &self,
        id: &str,
        cv: &str,
        revision: Option<i64>,
    ) -> Result<bool> {
        self.get_cv_version(cv)?;
        let a = self.get_application(id)?;
        Ok(self.conn.execute("UPDATE applications SET cv_version_id=?2,cv_snapshot_json=NULL,revision=revision+1,updated_at=?4 WHERE id=?1 AND revision=?3 AND deleted_at IS NULL",params![id,cv,revision.unwrap_or(a.revision),now_rfc3339_utc()])?==1)
    }
    pub fn restore_application_link(&self, before: &Application, revision: i64) -> Result<bool> {
        Ok(self.conn.execute("UPDATE applications SET cv_version_id=?2,cv_snapshot_json=?3,revision=revision+1,updated_at=?5 WHERE id=?1 AND revision=?4 AND deleted_at IS NULL",params![before.id,before.cv_version_id,before.cv_snapshot_json,revision,now_rfc3339_utc()])?==1)
    }
    pub fn delete_cv_if_revision(&self, id: &str, revision: i64) -> Result<bool> {
        Ok(self.conn.execute("DELETE FROM cv_versions WHERE id=?1 AND revision=?2 AND deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM applications WHERE cv_version_id=?1)",params![id,revision])?==1)
    }
    pub fn application_stats(&self) -> Result<Value> {
        let mut counts = serde_json::Map::new();
        for status in [
            "saved",
            "applied",
            "interview",
            "offer",
            "rejected",
            "withdrawn",
        ] {
            counts.insert(status.into(), json!(0));
        }
        for a in self.list_applications()? {
            let n = counts.get(&a.status).and_then(Value::as_u64).unwrap_or(0);
            counts.insert(a.status, json!(n + 1));
        }
        let mut weeks = Vec::new();
        // Eight calendar weeks, Monday through Sunday, including the current week.
        for i in (0..8).rev() {
            let offset = format!("-{} days", i * 7);
            let (week,count):(String,i64)=self.conn.query_row("SELECT date('now','weekday 0','-6 days',?1), (SELECT count(*) FROM applications WHERE deleted_at IS NULL AND applied_on >= date('now','weekday 0','-6 days',?1) AND applied_on < date('now','weekday 0','+1 days',?1))",[offset],|r|Ok((r.get(0)?,r.get(1)?)))?;
            weeks.push(json!({"week":week,"count":count}));
        }
        Ok(json!({"by_status":counts,"per_week":weeks}))
    }
}

pub fn agent_date() -> String {
    now_rfc3339_utc().chars().take(10).collect()
}
