use thiserror::Error;

#[derive(Debug, Error)]
pub enum Error {
    #[error("database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("migration error: {0}")]
    Migration(#[from] rusqlite_migration::Error),
    #[error("serialization error: {0}")]
    SerdeJson(#[from] serde_json::Error),
    #[error("not found: {entity} id {id}")]
    NotFound { entity: &'static str, id: String },
    #[error("fact not found or deleted: {fact_type} id {fact_id}")]
    FactUnavailable { fact_type: String, fact_id: String },
    #[error("unique constraint violated: {detail}")]
    UniqueViolation { detail: String },
    #[error("{0}")]
    InvalidInput(String),
}

pub type Result<T> = std::result::Result<T, Error>;
