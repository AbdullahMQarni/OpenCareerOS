//! Full backups combine migration-aware JSON and user Typst templates in a ZIP.
//! Importing JSON rather than copying SQLite lets older archives restore into a
//! newer schema using `Db::import_json` and its existing defaults and checks.

use std::collections::{HashMap, HashSet};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::Path;

use serde::{Deserialize, Serialize};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

use crate::{util::now_rfc3339_utc, Db, Error, Result};

const JSON_LIMIT: u64 = 64 * 1024 * 1024;
const TEMPLATE_LIMIT: u64 = 1024 * 1024;
const TEMPLATE_COUNT: usize = 200;
const MAX_ENTRIES: usize = 1000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArchiveSummary {
    pub templates: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RestoreReport {
    pub counts: HashMap<String, usize>,
    pub templates: usize,
}

#[derive(Serialize, Deserialize)]
struct Manifest {
    format: String,
    version: u32,
    app_version: String,
    schema_version: i64,
    created_at: String,
}

fn valid_template_name(name: &str) -> bool {
    const RESERVED: &[&str] = &[
        "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
        "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
    ];
    let Some(stem) = name.strip_suffix(".typ") else {
        return false;
    };
    // Reject what Windows (the strictest target) cannot store: reserved device
    // names, `<>"|?*:/\`, control characters, trailing dots or spaces.
    !stem.is_empty()
        && name.len() <= 100
        && !name.starts_with('.')
        && !name.contains("..")
        && !name.contains(['/', '\\', ':', '<', '>', '"', '|', '?', '*'])
        && !name.chars().any(char::is_control)
        && !stem.ends_with([' ', '.'])
        && !RESERVED.contains(&stem.to_lowercase().as_str())
}

fn read_limited(reader: impl Read, limit: u64, name: &str) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    reader.take(limit + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > limit {
        return Err(Error::InvalidInput(format!("{name} exceeds {limit} bytes")));
    }
    Ok(bytes)
}

/// Write a complete archive to `<out>.tmp`, then rename it over the destination.
/// A missing templates folder is treated as empty; only direct `.typ` files are saved.
pub fn write_archive(db: &Db, templates_dir: &Path, out: &Path) -> Result<ArchiveSummary> {
    let backup = db.export_json()?;
    let manifest = Manifest {
        format: "opencareeros-archive".into(),
        version: 1,
        app_version: env!("CARGO_PKG_VERSION").into(),
        schema_version: backup["schema_version"].as_i64().unwrap_or_default(),
        created_at: now_rfc3339_utc(),
    };
    let mut tmp = out.as_os_str().to_os_string();
    tmp.push(".tmp");
    let tmp = std::path::PathBuf::from(tmp);
    // A leftover from a crashed export must not block every later export.
    let _ = fs::remove_file(&tmp);
    let file = OpenOptions::new().write(true).create_new(true).open(&tmp)?;
    let result = (|| {
        let mut zip = ZipWriter::new(file);
        let options = SimpleFileOptions::default();
        for (name, bytes) in [
            ("manifest.json", serde_json::to_vec(&manifest)?),
            ("backup.json", serde_json::to_vec(&backup)?),
        ] {
            if bytes.len() as u64 > JSON_LIMIT {
                return Err(Error::InvalidInput(format!(
                    "{name} exceeds {JSON_LIMIT} bytes"
                )));
            }
            zip.start_file(name, options)?;
            zip.write_all(&bytes)?;
        }
        let entries = match fs::read_dir(templates_dir) {
            Ok(entries) => Some(entries),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
            Err(e) => return Err(e.into()),
        };
        let mut templates = 0;
        let mut names = HashSet::new();
        for entry in entries.into_iter().flatten() {
            let entry = entry?;
            if !entry.file_type()?.is_file() || entry.path().extension().is_none_or(|e| e != "typ")
            {
                continue;
            }
            let name = entry
                .file_name()
                .into_string()
                .map_err(|_| Error::InvalidInput("template filename must be UTF-8".into()))?;
            if !valid_template_name(&name)
                || templates >= TEMPLATE_COUNT
                || !names.insert(name.to_lowercase())
            {
                return Err(Error::InvalidInput(
                    "invalid or duplicate template name, or more than 200 templates".into(),
                ));
            }
            let bytes = read_limited(File::open(entry.path())?, TEMPLATE_LIMIT, &name)?;
            zip.start_file(format!("templates/{name}"), options)?;
            zip.write_all(&bytes)?;
            templates += 1;
        }
        zip.finish()?.sync_all()?;
        fs::rename(&tmp, out)?;
        Ok(ArchiveSummary { templates })
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

/// Validate the archive before importing its JSON transactionally, then write templates.
/// Same-named templates are overwritten; other existing user templates are retained.
/// A filesystem failure after the database import can leave templates partially restored.
pub fn restore_archive(db: &Db, templates_dir: &Path, archive: &Path) -> Result<RestoreReport> {
    let mut zip = ZipArchive::new(File::open(archive)?)?;
    let mut manifest = None;
    let mut backup = None;
    for (name, slot) in [
        ("manifest.json", &mut manifest),
        ("backup.json", &mut backup),
    ] {
        let entry = zip.by_name(name).map_err(|e| match e {
            zip::result::ZipError::FileNotFound => {
                Error::InvalidInput(format!("archive missing {name}"))
            }
            other => other.into(),
        })?;
        *slot = Some(read_limited(entry, JSON_LIMIT, name)?);
    }
    let manifest: Manifest = serde_json::from_slice(
        &manifest.ok_or_else(|| Error::InvalidInput("archive missing manifest.json".into()))?,
    )
    .map_err(|e| Error::InvalidInput(format!("invalid manifest.json: {e}")))?;
    if manifest.format != "opencareeros-archive" || manifest.version != 1 {
        return Err(Error::InvalidInput(
            "unsupported archive format or version".into(),
        ));
    }
    let backup: serde_json::Value = serde_json::from_slice(
        &backup.ok_or_else(|| Error::InvalidInput("archive missing backup.json".into()))?,
    )?;
    if backup["schema_version"].as_i64() != Some(manifest.schema_version) {
        return Err(Error::InvalidInput(
            "archive schema versions do not match".into(),
        ));
    }
    if zip.len() > MAX_ENTRIES {
        return Err(Error::InvalidInput("archive has too many entries".into()));
    }
    let mut template_names = Vec::new();
    for i in 0..zip.len() {
        let name = zip.by_index(i)?.name()?.into_owned();
        if name.starts_with("templates/") {
            template_names.push(name);
        }
    }
    let mut templates = Vec::new();
    let mut names = HashSet::new();
    for name in template_names {
        let filename = &name["templates/".len()..];
        if !valid_template_name(filename) || templates.len() >= TEMPLATE_COUNT {
            return Err(Error::InvalidInput(format!(
                "invalid template entry: {name}"
            )));
        }
        if !names.insert(filename.to_lowercase()) {
            return Err(Error::InvalidInput(format!("duplicate template: {name}")));
        }
        templates.push((
            filename.to_string(),
            read_limited(zip.by_name(&name)?, TEMPLATE_LIMIT, &name)?,
        ));
    }
    // Do not follow existing filesystem links when overwriting templates.
    for path in std::iter::once(templates_dir.to_path_buf())
        .chain(templates.iter().map(|(name, _)| templates_dir.join(name)))
    {
        match fs::symlink_metadata(&path) {
            Ok(meta) if meta.file_type().is_symlink() => {
                return Err(Error::InvalidInput(format!(
                    "template path is a symlink: {}",
                    path.display()
                )))
            }
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.into()),
            _ => {}
        }
    }
    // Fail before touching the database if a template could not be written later.
    if templates_dir.exists() && !templates_dir.is_dir() {
        return Err(Error::InvalidInput("templates path is not a folder".into()));
    }
    for (name, _) in &templates {
        let target = templates_dir.join(name);
        if target.exists() && !target.is_file() {
            return Err(Error::InvalidInput(format!(
                "template target is not a file: {name}"
            )));
        }
    }
    let report = db.import_json(&backup)?;
    fs::create_dir_all(templates_dir)?;
    for (name, bytes) in &templates {
        fs::write(templates_dir.join(name), bytes)?;
    }
    Ok(RestoreReport {
        counts: report.counts,
        templates: templates.len(),
    })
}
