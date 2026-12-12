use std::path::PathBuf;

use career_core::{
    ats_text, open, open_in_memory, Error, NewApplication, NewCvVersion, NewPosition, NewSkill,
};
use serde_json::json;
use tempfile::NamedTempFile;

fn sample_position(title: &str) -> NewPosition {
    NewPosition {
        title: title.to_string(),
        organization: Some("Acme".into()),
        ..Default::default()
    }
}

#[test]
fn migrations_fresh_memory_and_file_idempotent() {
    let _db = open_in_memory().expect("in-memory open");
    let tmp = NamedTempFile::new().unwrap();
    let path: PathBuf = tmp.path().into();
    let _db1 = open(&path).expect("file open first");
    let _db2 = open(&path).expect("file open second");
}

#[test]
fn position_skill_crud_and_fk() {
    let db = open_in_memory().unwrap();
    let pos = db.create_position(&sample_position("Engineer")).unwrap();
    let skill = db
        .create_skill(&NewSkill {
            name: "Rust".into(),
            ..Default::default()
        })
        .unwrap();
    db.link_position_skill(&pos.id, &skill.id).unwrap();
    let bad = db.link_position_skill(&pos.id, "00000000-0000-7000-8000-000000000099");
    assert!(bad.is_err());
}

#[test]
fn cv_override_isolated_between_cvs() {
    let db = open_in_memory().unwrap();
    let pos = db
        .create_position(&sample_position("Original Title"))
        .unwrap();
    let cv_a = db
        .create_cv_version(&NewCvVersion {
            name: "A".into(),
            language: "en".into(),
            template_id: None,
            section_order: None,
            preserve_diacritics: None,
            layout: None,
        })
        .unwrap();
    let cv_b = db
        .create_cv_version(&NewCvVersion {
            name: "B".into(),
            language: "en".into(),
            template_id: None,
            section_order: None,
            preserve_diacritics: None,
            layout: None,
        })
        .unwrap();
    let item_a = db.add_cv_item(&cv_a.id, "positions", &pos.id, 0).unwrap();
    db.add_cv_item(&cv_b.id, "positions", &pos.id, 0).unwrap();
    db.set_cv_item_override(&item_a.id, json!({ "title": "CV A Override" }))
        .unwrap();

    let resolved_a = db.resolve_cv(&cv_a.id).unwrap();
    let resolved_b = db.resolve_cv(&cv_b.id).unwrap();
    let raw = db.get_position(&pos.id).unwrap();

    assert_eq!(resolved_a.items[0].data["title"], json!("CV A Override"));
    assert_eq!(resolved_b.items[0].data["title"], json!("Original Title"));
    assert_eq!(raw.title, "Original Title");
}

#[test]
fn add_cv_item_rejects_missing_or_deleted_fact() {
    let db = open_in_memory().unwrap();
    let cv = db
        .create_cv_version(&NewCvVersion {
            name: "X".into(),
            language: "en".into(),
            template_id: None,
            section_order: None,
            preserve_diacritics: None,
            layout: None,
        })
        .unwrap();
    let missing = db.add_cv_item(&cv.id, "positions", "nope", 0);
    assert!(matches!(missing, Err(Error::FactUnavailable { .. })));

    let pos = db.create_position(&sample_position("Temp")).unwrap();
    let item = db.add_cv_item(&cv.id, "positions", &pos.id, 0).unwrap();
    db.soft_delete_position(&pos.id).unwrap();
    let deleted = db.add_cv_item(&cv.id, "positions", &pos.id, 1);
    assert!(matches!(deleted, Err(Error::FactUnavailable { .. })));
    drop(item);
}

#[test]
fn application_snapshot_immutable_after_fact_edit() {
    let db = open_in_memory().unwrap();
    let pos = db
        .create_position(&sample_position("Before Snapshot"))
        .unwrap();
    let cv = db
        .create_cv_version(&NewCvVersion {
            name: "App CV".into(),
            language: "en".into(),
            template_id: None,
            section_order: None,
            preserve_diacritics: None,
            layout: None,
        })
        .unwrap();
    db.add_cv_item(&cv.id, "positions", &pos.id, 0).unwrap();
    let app = db
        .create_application(&NewApplication {
            company: "Corp".into(),
            status: "saved".into(),
            role: None,
            url: None,
            applied_on: None,
            next_action: None,
            next_action_on: None,
            notes: None,
            cv_version_id: None,
        })
        .unwrap();
    db.snapshot_application(&app.id, &cv.id).unwrap();
    let snap_before = db.get_application(&app.id).unwrap().cv_snapshot_json;

    db.update_position(
        &pos.id,
        &NewPosition {
            title: "After Snapshot".into(),
            ..Default::default()
        },
    )
    .unwrap();

    let snap_after = db.get_application(&app.id).unwrap().cv_snapshot_json;
    assert_eq!(snap_before, snap_after);
    assert!(snap_after.as_ref().unwrap().contains("Before Snapshot"));
}

#[test]
fn soft_deleted_facts_excluded_from_list_and_resolve() {
    let db = open_in_memory().unwrap();
    let pos = db.create_position(&sample_position("Gone")).unwrap();
    let cv = db
        .create_cv_version(&NewCvVersion {
            name: "S".into(),
            language: "en".into(),
            template_id: None,
            section_order: None,
            preserve_diacritics: None,
            layout: None,
        })
        .unwrap();
    db.add_cv_item(&cv.id, "positions", &pos.id, 0).unwrap();
    db.soft_delete_position(&pos.id).unwrap();
    assert!(db.list_positions().unwrap().is_empty());
    let resolved = db.resolve_cv(&cv.id).unwrap();
    assert!(resolved.items.is_empty());
}

#[test]
fn arabic_title_round_trip_byte_identical() {
    let title = "مُهندِس بَرامِج أَوَّل";
    let db = open_in_memory().unwrap();
    let pos = db
        .create_position(&NewPosition {
            title: title.to_string(),
            ..Default::default()
        })
        .unwrap();
    let again = db.get_position(&pos.id).unwrap();
    assert_eq!(again.title, title);
    assert_eq!(again.title.as_bytes(), title.as_bytes());
}

#[test]
fn ats_text_fixture_phrase() {
    let input = "ط\u{064E}\u{0648}\u{0651}\u{0650}\u{0631}\u{064E}\u{062A}\u{064F} \u{062D}\u{064E}\u{0644}\u{0648}\u{0644}\u{064B}\u{0627}";
    assert_eq!(ats_text(input), "طورت حلولا");
}
