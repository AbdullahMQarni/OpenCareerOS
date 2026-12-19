use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Profile {
    pub id: String,
    pub full_name: String,
    pub headline: String,
    pub summary: String,
    pub location: String,
    pub lang: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Contact {
    pub id: String,
    pub kind: String,
    pub value: String,
    pub label: String,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Education {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub institution: String,
    pub degree: String,
    pub field: String,
    pub start_date: String,
    pub end_date: String,
    pub description: String,
    pub lang: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Language {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub name: String,
    pub proficiency: String,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Project {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub name: String,
    pub description: String,
    pub url: String,
    pub start_date: String,
    pub end_date: String,
    pub position_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Certificate {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub name: String,
    pub issuer: String,
    pub issued_on: String,
    pub expires_on: String,
    pub credential_url: String,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Position {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub title: String,
    pub organization: String,
    pub location: String,
    pub start_date: String,
    pub end_date: Option<String>,
    pub description: String,
    pub lang: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Skill {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub name: String,
    pub category: String,
    pub level: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Achievement {
    pub status: String,
    pub source: String,
    pub source_detail: Option<String>,
    pub revision: i64,
    pub id: String,
    pub text: String,
    pub metric: Option<String>,
    pub position_id: Option<String>,
    pub project_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CvVersion {
    pub origin: String,
    pub revision: i64,
    pub id: String,
    pub name: String,
    pub language: String,
    pub template_id: String,
    pub section_order: String,
    pub preserve_diacritics: bool,
    /// JSON object of layout knobs; "{}" means renderer defaults.
    pub layout_json: String,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CvItem {
    pub id: String,
    pub cv_id: String,
    pub fact_type: String,
    pub fact_id: String,
    pub overrides_json: Option<String>,
    pub hidden: bool,
    pub sort_order: i32,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Application {
    pub revision: i64,
    pub id: String,
    pub company: String,
    pub role: String,
    pub url: String,
    pub status: String,
    pub applied_on: String,
    pub next_action: String,
    pub next_action_on: String,
    pub notes: String,
    pub cv_version_id: Option<String>,
    pub cv_snapshot_json: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ResolvedCv {
    pub cv_id: String,
    pub name: String,
    pub language: String,
    pub template_id: String,
    pub section_order: serde_json::Value,
    pub preserve_diacritics: bool,
    pub layout: serde_json::Value,
    pub items: Vec<ResolvedCvItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ResolvedCvItem {
    pub fact_type: String,
    pub fact_id: String,
    pub sort_order: i32,
    pub data: serde_json::Value,
}

/// Input for creating/updating entities (id/timestamps optional on create).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewProfile {
    pub full_name: Option<String>,
    pub headline: Option<String>,
    pub summary: Option<String>,
    pub location: Option<String>,
    pub lang: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewContact {
    pub kind: String,
    pub value: String,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewEducation {
    pub institution: String,
    pub degree: Option<String>,
    pub field: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub description: Option<String>,
    pub lang: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewLanguage {
    pub name: String,
    pub proficiency: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewProject {
    pub name: String,
    pub description: Option<String>,
    pub url: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub position_id: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewCertificate {
    pub name: String,
    pub issuer: Option<String>,
    pub issued_on: Option<String>,
    pub expires_on: Option<String>,
    pub credential_url: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewPosition {
    pub title: String,
    pub organization: Option<String>,
    pub location: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub description: Option<String>,
    pub lang: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewSkill {
    pub name: String,
    pub category: Option<String>,
    pub level: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NewAchievement {
    pub text: String,
    pub metric: Option<String>,
    pub position_id: Option<String>,
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct UpdateCvItem {
    pub hidden: Option<bool>,
    pub sort_order: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewCvVersion {
    pub name: String,
    pub language: String,
    pub template_id: Option<String>,
    pub section_order: Option<serde_json::Value>,
    pub preserve_diacritics: Option<bool>,
    /// None keeps the stored layout on update.
    #[serde(default)]
    pub layout: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewApplication {
    pub company: String,
    pub role: Option<String>,
    pub url: Option<String>,
    pub status: String,
    pub applied_on: Option<String>,
    pub next_action: Option<String>,
    pub next_action_on: Option<String>,
    pub notes: Option<String>,
    pub cv_version_id: Option<String>,
}
