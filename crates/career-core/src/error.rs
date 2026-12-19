use thiserror::Error;

#[derive(Debug, Error)]
pub enum Error {
    #[error("file error: {0}")]
    Io(#[from] std::io::Error),
    #[error("archive error: {0}")]
    Zip(#[from] zip::result::ZipError),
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
    #[error("invalid backup format: expected {expected}")]
    InvalidBackupFormat { expected: String },
    #[error("backup schema version {backup_version} is newer than supported {current_version}")]
    UnsupportedBackupSchemaVersion {
        backup_version: i64,
        current_version: i64,
    },
}

pub type Result<T> = std::result::Result<T, Error>;
