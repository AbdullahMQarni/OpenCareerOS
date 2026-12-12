//! OpenCareerOS domain core: facts, CV overrides, and application snapshots.

mod db;
mod error;
mod facts;
mod migrate;
mod models;
mod rows;
mod text;
mod util;

pub use db::{open, open_in_memory, Db};
pub use error::{Error, Result};
pub use facts::json_merge;
pub use models::{
    Achievement, Application, CvItem, CvVersion, NewAchievement, NewApplication, NewCvVersion,
    NewPosition, NewSkill, Position, ResolvedCv, ResolvedCvItem, Skill, UpdateCvItem,
};
pub use text::ats_text;
