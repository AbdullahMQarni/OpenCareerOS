//! OpenCareerOS domain core: facts, CV overrides, and application snapshots.

mod agent;
pub mod archive;
mod backup;
pub use agent::AgentAction;
pub mod context;
mod db;
mod error;
mod facts;
mod migrate;
mod models;
mod rows;
mod text;
mod util;

pub use archive::{restore_archive, write_archive, ArchiveSummary, RestoreReport};
pub use backup::{ImportReport, EXPORT_FORMAT};
pub use db::{open, open_in_memory, Db};
pub use error::{Error, Result};
pub use facts::json_merge;
pub use models::{
    Achievement, Application, Certificate, Contact, CvItem, CvVersion, Education, Language,
    NewAchievement, NewApplication, NewCertificate, NewContact, NewCvVersion, NewEducation,
    NewLanguage, NewPosition, NewProfile, NewProject, NewSkill, Position, Profile, Project,
    ResolvedCv, ResolvedCvItem, Skill, UpdateCvItem,
};
pub use text::ats_text;

mod proposals;
pub use proposals::*;

pub mod memory;
