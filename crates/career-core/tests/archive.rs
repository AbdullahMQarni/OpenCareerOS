use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;

use career_core::{
    open, restore_archive, write_archive, Db, Error, NewContact, NewPosition, NewProfile,
};
use serde_json::{json, Value};
use tempfile::tempdir;
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

fn seed(db: &Db) {
    db.upsert_profile(&NewProfile {
        full_name: Some("مريم علي".into()),
        ..Default::default()
    })
    .unwrap();
    for title in ["Engineer", "Developer"] {
        db.create_position(&NewPosition {
            title: title.into(),
            ..Default::default()
        })
        .unwrap();
    }
    db.create_contact(&NewContact {
        kind: "email".into(),
        value: "user@example.com".into(),
        label: None,
    })
    .unwrap();
}

fn tables(db: &Db) -> Value {
    db.export_json().unwrap()["tables"].clone()
}

fn make_zip(path: &Path, entries: &[(&str, &[u8])]) {
    let mut zip = ZipWriter::new(File::create(path).unwrap());
    for (name, data) in entries {
        zip.start_file(*name, SimpleFileOptions::default()).unwrap();
        zip.write_all(data).unwrap();
    }
    zip.finish().unwrap();
}

#[test]
fn full_archive_round_trips_memory_and_all_user_skill_states() {
    let dir = tempdir().unwrap();
    let templates = dir.path().join("source/templates");
    let skills = dir.path().join("source/skills");
    fs::create_dir_all(skills.join("proposed")).unwrap();
    fs::create_dir_all(skills.join("archived")).unwrap();
    let content=b"---\nname: mine\ndescription: Workflow\ntools: [search_facts]\nversion: 1\n---\nAsk questions.";
    for file in ["mine.md", "proposed/new.md", "archived/old.md"] {
        fs::write(skills.join(file), content).unwrap();
    }
    let db = career_core::open_in_memory().unwrap();
    db.memory_create("user_profile", "Prefer Arabic").unwrap();
    db.memory_create("agent_note", "Use concise answers")
        .unwrap();
    let archive = dir.path().join("memory.ocosbak");
    write_archive(&db, &templates, &archive).unwrap();
    let copy = career_core::open_in_memory().unwrap();
    let destination = dir.path().join("copy/templates");
    restore_archive(&copy, &destination, &archive).unwrap();
    assert_eq!(tables(&db), tables(&copy));
    for file in ["mine.md", "proposed/new.md", "archived/old.md"] {
        assert_eq!(
            fs::read(dir.path().join("copy/skills").join(file)).unwrap(),
            content
        );
    }
}

#[test]
fn malicious_skill_archive_names_are_rejected_before_import() {
    let dir = tempdir().unwrap();
    let db = career_core::open_in_memory().unwrap();
    let archive = dir.path().join("base.ocosbak");
    write_archive(&db, &dir.path().join("templates"), &archive).unwrap();
    let base = archive_entries(&archive);
    for name in [
        "skills/../escape.md",
        "skills/proposed/../../escape.md",
        "skills/a\\b.md",
        "skills/con.md",
        "skills/a:b.md",
        "skills/.hidden.md",
        "skills/nested/no.md",
        "skills/proposed/aux.md",
        "skills/archived/../escape.md",
    ] {
        let bad = dir.path().join("bad.ocosbak");
        let mut entries: Vec<_> = base
            .iter()
            .map(|(n, b)| (n.as_str(), b.as_slice()))
            .collect();
        entries.push((name, b"attack"));
        make_zip(&bad, &entries);
        let copy = career_core::open_in_memory().unwrap();
        copy.memory_create("agent_note", "Keep this").unwrap();
        let before = tables(&copy);
        assert!(
            restore_archive(&copy, &dir.path().join("copy/templates"), &bad).is_err(),
            "{name}"
        );
        assert_eq!(tables(&copy), before);
    }
}

fn archive_entries(path: &Path) -> Vec<(String, Vec<u8>)> {
    let mut zip = ZipArchive::new(File::open(path).unwrap()).unwrap();
    (0..zip.len())
        .map(|i| {
            let mut entry = zip.by_index(i).unwrap();
            let name = entry.name().unwrap().into_owned();
            let mut bytes = Vec::new();
            entry.read_to_end(&mut bytes).unwrap();
            (name, bytes)
        })
        .collect()
}

fn rewrite_schema(source: &Path, destination: &Path, version: i64) {
    let mut entries = archive_entries(source);
    for (name, bytes) in &mut entries {
        if name == "manifest.json" || name == "backup.json" {
            let mut value: Value = serde_json::from_slice(bytes).unwrap();
            value["schema_version"] = json!(version);
            if name == "backup.json" && version < 4 {
                let tables = value["tables"].as_object_mut().unwrap();
                tables.remove("cv_claims");
                for kind in [
                    "positions",
                    "achievements",
                    "skills",
                    "projects",
                    "education",
                    "certificates",
                    "languages",
                ] {
                    for row in tables[kind].as_array_mut().unwrap() {
                        for col in ["status", "source", "source_detail", "revision"] {
                            row.as_object_mut().unwrap().remove(col);
                        }
                    }
                }
                for row in tables["cv_versions"].as_array_mut().unwrap() {
                    for col in ["origin", "revision"] {
                        row.as_object_mut().unwrap().remove(col);
                    }
                }
            }
            *bytes = serde_json::to_vec(&value).unwrap();
        }
    }
    let entries: Vec<_> = entries
        .iter()
        .map(|(n, b)| (n.as_str(), b.as_slice()))
        .collect();
    make_zip(destination, &entries);
}

#[test]
fn round_trip_to_fresh_database_and_templates() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("source.db")).unwrap();
    seed(&db);
    let templates = root.path().join("source-templates");
    fs::create_dir(&templates).unwrap();
    let first = "// قالب عربي\n#let cv = [مرحبا]".as_bytes();
    let second = b"#let cv = [Hello]\n\x00";
    fs::write(templates.join("arabic.typ"), first).unwrap();
    fs::write(templates.join("english.typ"), second).unwrap();
    fs::write(templates.join("ignored.txt"), "ignore").unwrap();
    fs::create_dir(templates.join("subfolder")).unwrap();
    fs::write(templates.join("subfolder/nested.typ"), "ignore").unwrap();
    let archive = root.path().join("backup.ocosbak");
    assert_eq!(
        write_archive(&db, &templates, &archive).unwrap().templates,
        2
    );
    let entries = archive_entries(&archive);
    assert_eq!(entries.len(), 4);
    let manifest: Value = serde_json::from_slice(&entries[0].1).unwrap();
    assert_eq!(manifest["format"], "opencareeros-archive");
    assert_eq!(manifest["version"], 1);
    assert_eq!(manifest["app_version"], env!("CARGO_PKG_VERSION"));
    chrono::DateTime::parse_from_rfc3339(manifest["created_at"].as_str().unwrap()).unwrap();
    let fresh = open(&root.path().join("destination.db")).unwrap();
    let destination = root.path().join("destination-templates");
    fs::create_dir(&destination).unwrap();
    let report = restore_archive(&fresh, &destination, &archive).unwrap();
    assert_eq!(report.templates, 2);
    for (table, rows) in tables(&db).as_object().unwrap() {
        assert_eq!(report.counts[table], rows.as_array().unwrap().len());
    }
    assert_eq!(tables(&db), tables(&fresh));
    assert_eq!(fs::read(destination.join("arabic.typ")).unwrap(), first);
    assert_eq!(fs::read(destination.join("english.typ")).unwrap(), second);
}

#[test]
fn wipe_and_restore_same_database_overwrites_only_matching_templates() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    seed(&db);
    let before = tables(&db);
    let templates = root.path().join("templates");
    fs::create_dir(&templates).unwrap();
    fs::write(templates.join("cv.typ"), b"original").unwrap();
    let archive = root.path().join("backup.ocosbak");
    write_archive(&db, &templates, &archive).unwrap();
    let mut empty = db.export_json().unwrap();
    empty["tables"] = json!({});
    db.import_json(&empty).unwrap();
    fs::remove_file(templates.join("cv.typ")).unwrap();
    assert!(db.get_profile().unwrap().is_none());
    restore_archive(&db, &templates, &archive).unwrap();
    assert_eq!(tables(&db), before);
    assert_eq!(fs::read(templates.join("cv.typ")).unwrap(), b"original");
    fs::write(templates.join("cv.typ"), b"changed").unwrap();
    fs::write(templates.join("keep.typ"), b"keep").unwrap();
    restore_archive(&db, &templates, &archive).unwrap();
    assert_eq!(fs::read(templates.join("cv.typ")).unwrap(), b"original");
    assert_eq!(fs::read(templates.join("keep.typ")).unwrap(), b"keep");
}

#[test]
fn older_schema_restores_and_future_schema_changes_nothing() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    seed(&db);
    let templates = root.path().join("templates");
    fs::create_dir(&templates).unwrap();
    fs::write(templates.join("cv.typ"), b"backup").unwrap();
    let archive = root.path().join("backup.ocosbak");
    write_archive(&db, &templates, &archive).unwrap();
    let version = db.export_json().unwrap()["schema_version"]
        .as_i64()
        .unwrap();
    let older = root.path().join("older.ocosbak");
    rewrite_schema(&archive, &older, (version - 1).max(0));
    let fresh = open(&root.path().join("fresh.db")).unwrap();
    let destination = root.path().join("destination");
    restore_archive(&fresh, &destination, &older).unwrap();
    assert_eq!(tables(&fresh), tables(&db));
    let future = root.path().join("future.ocosbak");
    rewrite_schema(&archive, &future, version + 1);
    fs::write(destination.join("cv.typ"), b"unchanged").unwrap();
    fs::write(destination.join("keep.typ"), b"keep").unwrap();
    fresh
        .upsert_profile(&NewProfile {
            full_name: Some("Different".into()),
            ..Default::default()
        })
        .unwrap();
    let before = tables(&fresh);
    assert!(matches!(
        restore_archive(&fresh, &destination, &future),
        Err(Error::UnsupportedBackupSchemaVersion { .. })
    ));
    assert_eq!(tables(&fresh), before);
    assert_eq!(fs::read(destination.join("cv.typ")).unwrap(), b"unchanged");
    assert_eq!(fs::read_dir(&destination).unwrap().count(), 2);
    assert_eq!(fs::read(destination.join("keep.typ")).unwrap(), b"keep");
}

#[test]
fn malicious_template_entries_are_rejected_before_any_mutation() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    seed(&db);
    let templates = root.path().join("templates");
    let base = root.path().join("base.ocosbak");
    write_archive(&db, &templates, &base).unwrap();
    let entries = archive_entries(&base);
    let before = tables(&db);
    for name in [
        "templates/../evil.typ",
        "templates/sub/x.typ",
        "templates/\\evil.typ",
        "templates/C:evil.typ",
        "templates/.hidden.typ",
        "templates/",
        "templates/other.txt",
        "templates/NUL.typ",
        "templates/com1.typ",
        "templates/a?.typ",
        "templates/bad .typ",
        "templates/dots...typ",
    ] {
        let archive = root.path().join("malicious.ocosbak");
        make_zip(
            &archive,
            &[
                ("manifest.json", &entries[0].1),
                ("backup.json", &entries[1].1),
                ("templates/valid.typ", b"valid"),
                (name, b"evil"),
            ],
        );
        assert!(matches!(
            restore_archive(&db, &templates, &archive),
            Err(Error::InvalidInput(_))
        ));
        assert_eq!(tables(&db), before);
        assert!(!templates.exists());
        assert!(!root.path().join("evil.typ").exists());
    }
}

#[test]
fn corrupt_archive_returns_error() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    let archive = root.path().join("bad.ocosbak");
    for bytes in [b"not a zip".as_slice(), b"PK\x03\x04truncated"] {
        fs::write(&archive, bytes).unwrap();
        assert!(restore_archive(&db, &root.path().join("templates"), &archive).is_err());
    }
}

#[test]
fn failed_write_preserves_existing_archive_and_cleans_temp_file() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    let templates = root.path().join("templates");
    let archive = root.path().join("backup.ocosbak");
    assert_eq!(
        write_archive(&db, &templates, &archive).unwrap().templates,
        0
    );
    let before = fs::read(&archive).unwrap();
    fs::create_dir(&templates).unwrap();
    fs::write(templates.join("huge.typ"), vec![0; 1024 * 1024 + 1]).unwrap();
    assert!(write_archive(&db, &templates, &archive).is_err());
    assert_eq!(fs::read(&archive).unwrap(), before);
    assert!(!root.path().join("backup.ocosbak.tmp").exists());
    fs::remove_file(templates.join("huge.typ")).unwrap();
    write_archive(&db, &templates, &archive).unwrap();
    assert!(restore_archive(&db, &templates, &archive).is_ok());
}

#[test]
fn invalid_manifest_missing_files_and_template_limits_change_nothing() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    seed(&db);
    let templates = root.path().join("templates");
    let base = root.path().join("base.ocosbak");
    write_archive(&db, &templates, &base).unwrap();
    let entries = archive_entries(&base);
    let archive = root.path().join("invalid.ocosbak");
    let before = tables(&db);
    for field in ["format", "version", "schema_version"] {
        let mut manifest: Value = serde_json::from_slice(&entries[0].1).unwrap();
        manifest[field] = if field == "format" {
            json!("other")
        } else {
            json!(999)
        };
        make_zip(
            &archive,
            &[
                ("manifest.json", &serde_json::to_vec(&manifest).unwrap()),
                ("backup.json", &entries[1].1),
            ],
        );
        assert!(restore_archive(&db, &templates, &archive).is_err());
    }
    for entry in &entries {
        make_zip(&archive, &[(entry.0.as_str(), &entry.1)]);
        assert!(matches!(
            restore_archive(&db, &templates, &archive),
            Err(Error::InvalidInput(_))
        ));
    }
    let large = vec![0; 1024 * 1024 + 1];
    make_zip(
        &archive,
        &[
            ("manifest.json", &entries[0].1),
            ("backup.json", &entries[1].1),
            ("templates/large.typ", &large),
        ],
    );
    assert!(matches!(
        restore_archive(&db, &templates, &archive),
        Err(Error::InvalidInput(_))
    ));
    let mut zip = ZipWriter::new(File::create(&archive).unwrap());
    for (name, bytes) in &entries {
        zip.start_file(name, SimpleFileOptions::default()).unwrap();
        zip.write_all(bytes).unwrap();
    }
    for i in 0..201 {
        zip.start_file(format!("templates/{i}.typ"), SimpleFileOptions::default())
            .unwrap();
    }
    zip.finish().unwrap();
    assert!(matches!(
        restore_archive(&db, &templates, &archive),
        Err(Error::InvalidInput(_))
    ));
    assert_eq!(tables(&db), before);
    assert!(!templates.exists());
}

#[test]
fn stale_tmp_does_not_block_export_and_file_templates_dir_is_rejected_before_import() {
    let root = tempdir().unwrap();
    let db = open(&root.path().join("data.db")).unwrap();
    seed(&db);
    let out = root.path().join("b.ocosbak");
    std::fs::write(root.path().join("b.ocosbak.tmp"), b"stale").unwrap();
    write_archive(&db, &root.path().join("templates"), &out).unwrap();

    let before = tables(&db);
    let not_a_dir = root.path().join("templates-file");
    std::fs::write(&not_a_dir, b"x").unwrap();
    assert!(matches!(
        restore_archive(&db, &not_a_dir, &out),
        Err(Error::InvalidInput(_))
    ));
    assert_eq!(tables(&db), before);
}
