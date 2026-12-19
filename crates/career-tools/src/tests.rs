use super::*;
fn db() -> Db {
    career_core::open_in_memory().unwrap()
}
fn create(db: &Db) -> ToolOutcome {
    execute(
        db,
        "create_application",
        &json!({"company":"Acme","role":"Engineer","notes":"original"}),
    )
    .unwrap()
}
#[test]
fn registry_metadata_and_validation() {
    let r = ToolRegistry::builtin();
    assert_eq!(r.0.len(), 5);
    for t in &r.0 {
        assert!(t.input_schema.is_object());
        assert!(!t.label_key.is_empty());
        assert!(t.description.ends_with('.'));
        assert!(matches!(
            t.risk,
            Risk::Read | Risk::Write | Risk::Destructive
        ));
    }
    for args in [
        json!({}),
        json!({"company":1}),
        json!({"company":"a","secret":true}),
        json!({"company":"a","status":"unknown"}),
        json!({"company":"a".repeat(201)}),
    ] {
        assert!(matches!(
            r.validate("create_application", &args),
            Err(Error::Validation(_))
        ));
    }
    assert!(r
        .validate("list_applications", &json!({"limit":51}))
        .is_err());
    assert!(r
        .validate("list_applications", &json!({"limit":1.5}))
        .is_err());
    assert!(r
        .validate("search_facts", &json!({"query":"a","kinds":["contacts"]}))
        .is_err());
    let mut errors = vec![];
    validate(&json!({"type":"boolean"}), &json!("true"), "$", &mut errors);
    assert_eq!(errors.len(), 1);
}
#[test]
fn resolved_summary_revision_conflict_and_guarded_undo() {
    let db = db();
    let created = create(&db);
    let id = created.result["id"].as_str().unwrap();
    let args = json!({"id":id,"status":"applied","note":"sent"});
    let pending = describe_pending(&db, "update_application_status", &args).unwrap();
    assert!(pending.summary.contains("Acme"));
    assert_eq!(pending.changes[1].after.as_deref(), Some("original\nsent"));
    let changed = execute_guarded(&db, "update_application_status", &args, Some(1)).unwrap();
    assert_eq!(db.get_application(id).unwrap().revision, 2);
    let count = db.list_agent_actions(50).unwrap().len();
    assert!(matches!(
        execute_guarded(&db, "update_application_status", &args, Some(1)),
        Err(Error::Conflict)
    ));
    assert_eq!(db.list_agent_actions(50).unwrap().len(), count);
    assert!(!undo(&db, &created.action_id).unwrap().ok);
    assert!(undo(&db, &changed.action_id).unwrap().ok);
    let restored = db.get_application(id).unwrap();
    assert_eq!(restored.status, "saved");
    assert_eq!(restored.notes, "original");
    assert_eq!(restored.revision, 3);
    assert!(undo(&db, &changed.action_id).unwrap().ok);
    assert_eq!(db.list_agent_actions(50).unwrap().len(), count + 1);
}
#[test]
fn created_undo_and_edit_refusal() {
    let db = db();
    let a = create(&db);
    let id = a.result["id"].as_str().unwrap();
    assert!(undo(&db, &a.action_id).unwrap().ok);
    assert!(db.get_application(id).is_err());
    let b = create(&db);
    let id = b.result["id"].as_str().unwrap();
    let input: NewApplication =
        serde_json::from_value(json!({"company":"Edited","status":"saved"})).unwrap();
    db.update_application(id, &input).unwrap();
    assert_eq!(undo(&db, &b.action_id).unwrap().message, "changed since");
    assert_eq!(db.get_application(id).unwrap().company, "Edited");
}
#[test]
fn failed_mutation_and_receipt_insertion_roll_back() {
    let db = db();
    assert!(execute(
        &db,
        "update_application_status",
        &json!({"id":"missing","status":"offer"})
    )
    .is_err());
    assert!(db.list_agent_actions(50).unwrap().is_empty());
    db.connection().execute_batch("CREATE TRIGGER reject_audit BEFORE INSERT ON agent_actions BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
    assert!(execute(&db, "create_application", &json!({"company":"Acme"})).is_err());
    assert!(db.list_applications().unwrap().is_empty());
    assert!(db.list_agent_actions(50).unwrap().is_empty());
}
#[test]
fn read_filters_search_and_bounded_results() {
    let db = db();
    for n in 0..55 {
        execute(
            &db,
            "create_application",
            &json!({"company":format!("Acme {n}"),"notes":"x".repeat(2000)}),
        )
        .unwrap();
    }
    let out = execute(&db, "list_applications", &json!({})).unwrap();
    assert!(out.result.as_array().unwrap().len() <= 50);
    assert!(out.result.to_string().chars().count() <= 4000);
    assert_eq!(
        execute(&db, "list_applications", &json!({"status":"offer"}))
            .unwrap()
            .result,
        json!([])
    );
    db.create_skill(&career_core::NewSkill {
        name: "Rust".into(),
        category: None,
        level: None,
    })
    .unwrap();
    db.create_contact(&career_core::NewContact {
        kind: "email".into(),
        value: "Rust private contact".into(),
        label: None,
    })
    .unwrap();
    let result = execute(&db, "search_facts", &json!({"query":"rust"}))
        .unwrap()
        .result;
    assert_eq!(result.as_array().unwrap().len(), 1);
    assert_eq!(result[0]["kind"], "skills");
    assert!(!result.to_string().contains("private"));
}
#[test]
fn backups_preserve_audit_and_revision_and_accept_older_schema() {
    let db = db();
    let a = create(&db);
    let id = a.result["id"].as_str().unwrap();
    execute_guarded(
        &db,
        "update_application_status",
        &json!({"id":id,"status":"offer"}),
        Some(1),
    )
    .unwrap();
    let backup = db.export_json().unwrap();
    let restored = career_core::open_in_memory().unwrap();
    restored.import_json(&backup).unwrap();
    assert_eq!(restored.get_application(id).unwrap().revision, 2);
    assert_eq!(restored.list_agent_actions(50).unwrap().len(), 2);
    let mut old = backup;
    old["schema_version"] = json!(2);
    old["tables"]
        .as_object_mut()
        .unwrap()
        .remove("agent_actions");
    for a in old["tables"]["applications"].as_array_mut().unwrap() {
        a.as_object_mut().unwrap().remove("revision");
    }
    restored.import_json(&old).unwrap();
    assert_eq!(restored.get_application(id).unwrap().revision, 1);
    assert!(restored.list_agent_actions(50).unwrap().is_empty());
}
