use career_core::{
    open_in_memory, Error, NewCertificate, NewContact, NewEducation, NewLanguage, NewPosition,
    NewProfile, NewProject, NewSkill, EXPORT_FORMAT,
};

fn strip_exported_at(mut v: serde_json::Value) -> serde_json::Value {
    if let Some(obj) = v.as_object_mut() {
        obj.remove("exported_at");
    }
    v
}

#[test]
fn profile_upsert_and_get() {
    let db = open_in_memory().unwrap();
    assert!(db.get_profile().unwrap().is_none());
    let p = db
        .upsert_profile(&NewProfile {
            full_name: Some("Ada Lovelace".into()),
            headline: Some("Engineer".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(p.full_name, "Ada Lovelace");
    let again = db.get_profile().unwrap().unwrap();
    assert_eq!(again.id, p.id);
    let updated = db
        .upsert_profile(&NewProfile {
            full_name: Some("Ada L.".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(updated.id, p.id);
    assert_eq!(updated.full_name, "Ada L.");
}

#[test]
fn contact_crud_round_trip_and_soft_delete() {
    let db = open_in_memory().unwrap();
    let c = db
        .create_contact(&NewContact {
            kind: "email".into(),
            value: "a@b.co".into(),
            label: Some("work".into()),
        })
        .unwrap();
    assert_eq!(db.get_contact(&c.id).unwrap().value, "a@b.co");
    let u = db
        .update_contact(
            &c.id,
            &NewContact {
                kind: "email".into(),
                value: "c@d.co".into(),
                label: None,
            },
        )
        .unwrap();
    assert_eq!(u.value, "c@d.co");
    assert_eq!(db.list_contacts().unwrap().len(), 1);
    db.soft_delete_contact(&c.id).unwrap();
    assert!(db.get_contact(&c.id).is_err());
    assert!(db.list_contacts().unwrap().is_empty());
}

#[test]
fn education_crud_round_trip_and_soft_delete() {
    let db = open_in_memory().unwrap();
    let e = db
        .create_education(&NewEducation {
            institution: "MIT".into(),
            degree: Some("BSc".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(db.get_education(&e.id).unwrap().institution, "MIT");
    db.update_education(
        &e.id,
        &NewEducation {
            institution: "MIT".into(),
            field: Some("CS".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(db.list_education().unwrap().len(), 1);
    db.soft_delete_education(&e.id).unwrap();
    assert!(db.get_education(&e.id).is_err());
    assert!(db.list_education().unwrap().is_empty());
}

#[test]
fn language_crud_round_trip_and_soft_delete() {
    let db = open_in_memory().unwrap();
    let lang = db
        .create_language(&NewLanguage {
            name: "Arabic".into(),
            proficiency: Some("native".into()),
        })
        .unwrap();
    assert_eq!(db.get_language(&lang.id).unwrap().name, "Arabic");
    db.update_language(
        &lang.id,
        &NewLanguage {
            name: "English".into(),
            proficiency: Some("fluent".into()),
        },
    )
    .unwrap();
    assert_eq!(db.list_languages().unwrap().len(), 1);
    db.soft_delete_language(&lang.id).unwrap();
    assert!(db.get_language(&lang.id).is_err());
    assert!(db.list_languages().unwrap().is_empty());
}

#[test]
fn project_crud_link_skill_and_soft_delete() {
    let db = open_in_memory().unwrap();
    let pos = db
        .create_position(&NewPosition {
            title: "Dev".into(),
            ..Default::default()
        })
        .unwrap();
    let skill = db
        .create_skill(&NewSkill {
            name: "Rust".into(),
            ..Default::default()
        })
        .unwrap();
    let proj = db
        .create_project(&NewProject {
            name: "OpenCareerOS".into(),
            position_id: Some(pos.id.clone()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(db.get_project(&proj.id).unwrap().name, "OpenCareerOS");
    db.link_project_skill(&proj.id, &skill.id).unwrap();
    assert!(db.link_project_skill(&proj.id, "missing").is_err());
    db.soft_delete_project(&proj.id).unwrap();
    assert!(db.get_project(&proj.id).is_err());
    assert!(db.list_projects().unwrap().is_empty());
}

#[test]
fn certificate_crud_round_trip_and_soft_delete() {
    let db = open_in_memory().unwrap();
    let cert = db
        .create_certificate(&NewCertificate {
            name: "AWS".into(),
            issuer: Some("Amazon".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(db.get_certificate(&cert.id).unwrap().name, "AWS");
    db.update_certificate(
        &cert.id,
        &NewCertificate {
            name: "AWS Pro".into(),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(db.list_certificates().unwrap().len(), 1);
    db.soft_delete_certificate(&cert.id).unwrap();
    assert!(db.get_certificate(&cert.id).is_err());
    assert!(db.list_certificates().unwrap().is_empty());
}

#[test]
fn export_import_round_trip_includes_tombstones() {
    let db = open_in_memory().unwrap();
    let pos = db
        .create_position(&NewPosition {
            title: "Keep".into(),
            ..Default::default()
        })
        .unwrap();
    let gone = db
        .create_position(&NewPosition {
            title: "Tombstone".into(),
            ..Default::default()
        })
        .unwrap();
    db.soft_delete_position(&gone.id).unwrap();
    db.upsert_profile(&NewProfile {
        full_name: Some("User".into()),
        ..Default::default()
    })
    .unwrap();

    let exported = db.export_json().unwrap();
    assert_eq!(exported["format"], EXPORT_FORMAT);
    let positions = exported["tables"]["positions"].as_array().unwrap();
    assert_eq!(positions.len(), 2);
    assert!(positions
        .iter()
        .any(|r| r["id"] == pos.id && r["deleted_at"].is_null()));
    assert!(positions
        .iter()
        .any(|r| r["id"] == gone.id && !r["deleted_at"].is_null()));

    let db2 = open_in_memory().unwrap();
    db2.import_json(&exported).unwrap();
    let exported2 = db2.export_json().unwrap();
    assert_eq!(strip_exported_at(exported), strip_exported_at(exported2));
}

#[test]
fn import_rejects_bad_format_without_mutating_data() {
    let db = open_in_memory().unwrap();
    db.create_contact(&NewContact {
        kind: "email".into(),
        value: "x@y.z".into(),
        label: None,
    })
    .unwrap();
    let before = db.export_json().unwrap();
    let bad = serde_json::json!({
        "format": "wrong",
        "schema_version": 0,
        "tables": {}
    });
    let err = db.import_json(&bad).unwrap_err();
    assert!(matches!(err, Error::InvalidBackupFormat { .. }));
    let after = db.export_json().unwrap();
    assert_eq!(strip_exported_at(before), strip_exported_at(after));
}

#[test]
fn import_rejects_future_schema_version_without_mutating_data() {
    let db = open_in_memory().unwrap();
    db.create_contact(&NewContact {
        kind: "phone".into(),
        value: "+1".into(),
        label: None,
    })
    .unwrap();
    let before = db.export_json().unwrap();
    let bad = serde_json::json!({
        "format": EXPORT_FORMAT,
        "schema_version": 9_999_999,
        "tables": {}
    });
    let err = db.import_json(&bad).unwrap_err();
    assert!(matches!(err, Error::UnsupportedBackupSchemaVersion { .. }));
    let after = db.export_json().unwrap();
    assert_eq!(strip_exported_at(before), strip_exported_at(after));
}

#[test]
fn set_position_skills_replaces_links() {
    let db = career_core::open_in_memory().unwrap();
    let pos = db
        .create_position(&career_core::NewPosition {
            title: "PM".into(),
            ..Default::default()
        })
        .unwrap();
    let mk = |n: &str| {
        db.create_skill(&career_core::NewSkill {
            name: n.into(),
            ..Default::default()
        })
        .unwrap()
        .id
    };
    let (a, b, c) = (mk("A"), mk("B"), mk("C"));
    db.set_position_skills(&pos.id, &[a.clone(), b.clone()])
        .unwrap();
    db.set_position_skills(&pos.id, &[b.clone(), c.clone(), c.clone()])
        .unwrap();
    let links = db.list_position_skill_links().unwrap();
    assert_eq!(
        links,
        vec![(pos.id.clone(), b), (pos.id.clone(), c.clone())]
    );
    db.soft_delete_skill(&c).unwrap();
    assert_eq!(db.list_position_skill_links().unwrap().len(), 1);
    assert!(db
        .set_position_skills(&pos.id, &["missing".into()])
        .is_err());
    assert_eq!(db.list_position_skill_links().unwrap().len(), 1);
}

#[test]
fn cv_layout_defaults_persists_and_is_kept_when_omitted() {
    let db = career_core::open_in_memory().unwrap();
    let base = career_core::NewCvVersion {
        name: "CV".into(),
        language: "ar".into(),
        template_id: None,
        section_order: None,
        preserve_diacritics: None,
        layout: None,
    };
    let cv = db.create_cv_version(&base).unwrap();
    assert_eq!(cv.layout_json, "{}");
    let layout = serde_json::json!({"font_size_pt": 11.0, "margin_mm": 14});
    let cv = db
        .update_cv_version(
            &cv.id,
            &career_core::NewCvVersion {
                layout: Some(layout.clone()),
                ..base.clone()
            },
        )
        .unwrap();
    let cv = db.update_cv_version(&cv.id, &base).unwrap();
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&cv.layout_json).unwrap(),
        layout
    );
    assert_eq!(db.resolve_cv(&cv.id).unwrap().layout, layout);
    let bad = career_core::NewCvVersion {
        layout: Some(serde_json::json!([1])),
        ..base
    };
    assert!(db.update_cv_version(&cv.id, &bad).is_err());
}
