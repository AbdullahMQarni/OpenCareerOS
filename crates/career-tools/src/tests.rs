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
    assert_eq!(r.0.len(), 17);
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
    let saved = db.export_json().unwrap();
    let row = saved["tables"]["applications"]
        .as_array()
        .unwrap()
        .iter()
        .find(|v| v["id"] == id)
        .unwrap();
    assert!(!row["deleted_at"].is_null());
    assert_eq!(row["revision"], 2);
    let b = create(&db);
    let id = b.result["id"].as_str().unwrap();
    let input: NewApplication =
        serde_json::from_value(json!({"company":"Edited","status":"saved"})).unwrap();
    db.update_application(id, &input).unwrap();
    assert_eq!(undo(&db, &b.action_id).unwrap().message, "changed since");
    assert_eq!(db.get_application(id).unwrap().company, "Edited");
}

#[test]
fn required_strings_search_minimum_and_visible_defaults() {
    let db = db();
    let r = ToolRegistry::builtin();
    for (name, args) in [
        ("create_application", json!({"company":""})),
        ("get_application", json!({"id":""})),
        ("search_facts", json!({"query":""})),
        ("search_facts", json!({"query":"ع"})),
        ("remember", json!({"kind":"agent_note","text":""})),
    ] {
        assert!(r.validate(name, &args).is_err());
    }
    assert!(r.validate("search_facts", &json!({"query":"عمل"})).is_ok());
    let args = json!({"company":"Acme"});
    let card = describe_pending(&db, "create_application", &args).unwrap();
    let out = execute(&db, "create_application", &args).unwrap();
    let a = db
        .get_application(out.result["id"].as_str().unwrap())
        .unwrap();
    for (key, value) in [
        ("company", a.company),
        ("status", a.status),
        ("role", a.role),
        ("url", a.url),
        ("notes", a.notes),
        ("applied_on", a.applied_on),
        ("next_action", a.next_action),
        ("next_action_on", a.next_action_on),
    ] {
        assert!(
            card.changes
                .iter()
                .any(|c| c.field == key && c.after.as_deref() == Some(value.as_str())),
            "{key}"
        );
    }
}

#[test]
fn skills_validation_staging_approval_rejection_and_problems() {
    let dir = std::env::temp_dir().join(format!(
        "ocos-skills-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let args = json!({"name":"my-skill","description":"My workflow","tools":["search_facts","remember"],"body":"Ask the user for their preferences."});
    let db = db();
    let out = execute_with_skills(&db, "propose_skill", &args, None, Some(&dir)).unwrap();
    assert_eq!(out.result["status"], "proposed");
    assert!(find_playbook(Some(&dir), "my-skill").is_none());
    let list = playbooks_list(&dir);
    assert!(list.problems.is_empty());
    assert_eq!(list.playbooks.len(), 5);
    skill_decide(&dir, "my-skill", true).unwrap();
    assert_eq!(
        find_playbook(Some(&dir), "my-skill").unwrap().source,
        "user"
    );
    propose_skill(&dir, &args).unwrap();
    skill_decide(&dir, "my-skill", false).unwrap();
    assert!(!dir.join("proposed/my-skill.md").exists());
    assert!(dir.join("my-skill.md").exists());
    for name in [
        "../escape",
        "CON",
        "con",
        "a/b",
        "a\\b",
        "a:b",
        ".hidden",
        "nul",
        "com1",
    ] {
        let mut bad = args.clone();
        bad["name"] = json!(name);
        assert!(propose_skill(&dir, &bad).is_err(), "{name}");
        assert!(skill_decide(&dir, name, true).is_err());
    }
    let mut bad = args.clone();
    bad["tools"] = json!(["raw_sql"]);
    assert!(propose_skill(&dir, &bad).is_err());
    std::fs::write(dir.join("broken.md"), "not front matter").unwrap();
    std::fs::write(
        dir.join("mismatch.md"),
        include_str!("../playbooks/apply.md"),
    )
    .unwrap();
    assert_eq!(playbooks_list(&dir).problems.len(), 2);
    assert!(parse_skill("---\nname: x\ndescription: X\ntools: [search_facts, search_facts]\nversion: 1\n---\nDo work","user").is_err());
    std::fs::remove_dir_all(dir).unwrap();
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
#[test]
fn bundle_tools_validate_per_kind_and_never_propose_verified_facts() {
    let db = db();
    let registry = ToolRegistry::builtin();
    registry
        .validate(
            "propose_fact",
            &json!({"kind":"position","fields":{"title":"Engineer","end_date":null,"lang":null}}),
        )
        .unwrap();
    assert!(registry
        .validate(
            "propose_fact",
            &json!({"kind":"position","fields":{"title":null}})
        )
        .is_err());
    for args in [
        json!({"kind":"skill","fields":{"name":"Rust","status":"verified"}}),
        json!({"kind":"position","fields":{"name":"wrong"}}),
        json!({"kind":"language","fields":{"name":"Arabic","source":"user"}}),
    ] {
        assert!(registry.validate("propose_fact", &args).is_err());
    }
    for (kind, fields) in [
        ("position", json!({"title":"Engineer"})),
        ("achievement", json!({"text":"Built a system"})),
        ("skill", json!({"name":"Rust"})),
        ("project", json!({"name":"Portal"})),
        ("education", json!({"institution":"University"})),
        ("certificate", json!({"name":"Certificate"})),
        ("language", json!({"name":"Arabic"})),
    ] {
        let args = json!({"kind":kind,"fields":fields});
        let summary = describe_pending(&db, "propose_fact", &args).unwrap();
        assert!(summary
            .changes
            .iter()
            .any(|c| c.field == "status" && c.after.as_deref() == Some("draft")));
        let out = execute(&db, "propose_fact", &args).unwrap();
        assert_eq!(out.result["status"], "draft");
        assert!(undo(&db, &out.action_id).unwrap().ok);
    }
    let out = execute(
        &db,
        "propose_fact",
        &json!({"kind":"skill","fields":{"name":"Rust"}}),
    )
    .unwrap();
    let id = out.result["id"].as_str().unwrap();
    assert!(execute(&db, "search_facts", &json!({"query":"Rust"}))
        .unwrap()
        .result
        .as_array()
        .unwrap()
        .is_empty());
    assert!(execute(&db, "get_fact", &json!({"kind":"skill","id":id})).is_err());
    db.inbox_decide("skill", id, true).unwrap();
    assert!(!undo(&db, &out.action_id).unwrap().ok);
    assert_eq!(
        execute(&db, "get_fact", &json!({"kind":"skill","id":id}))
            .unwrap()
            .result["status"],
        "verified"
    );
}
fn cv_args(db: &Db) -> Value {
    let a = db
        .create_achievement(&career_core::NewAchievement {
            text: "Delivered 20% at Acme".into(),
            ..Default::default()
        })
        .unwrap();
    json!({"name":"Tailored","language":"en","items":[{"kind":"achievement","id":a.id}],"claims":[{"item_kind":"achievement","item_id":a.id,"text":"Delivered 20% at Acme","evidence":[{"kind":"achievement","id":a.id}]}]})
}
#[test]
fn cv_creation_claim_review_and_undo_conflicts() {
    let db = db();
    let args = cv_args(&db);
    let desc = describe_pending(&db, "create_cv_draft", &args).unwrap();
    assert!(desc
        .changes
        .iter()
        .any(|c| c.after.as_ref().is_some_and(|s| s.contains("Acme"))));
    let out = execute(&db, "create_cv_draft", &args).unwrap();
    let id = out.result["id"].as_str().unwrap();
    assert_eq!(db.get_cv_version(id).unwrap().origin, "agent");
    assert!(undo(&db, &out.action_id).unwrap().ok);
    let out = execute(&db, "create_cv_draft", &args).unwrap();
    let id = out.result["id"].as_str().unwrap();
    let claim = db.cv_claims_list(id).unwrap().remove(0);
    db.cv_claim_decide(&claim.id, true, None).unwrap();
    assert!(!undo(&db, &out.action_id).unwrap().ok);
    let got = execute(&db, "get_cv", &json!({"cv_id":id})).unwrap();
    assert_eq!(got.result["items"][0]["fact_id"], args["items"][0]["id"]);
    assert_eq!(
        got.result["items"][0]["data"]["text"],
        "Delivered 20% at Acme"
    );
}
#[test]
fn notes_links_and_linked_creation_are_guarded_and_reversible() {
    let db = db();
    let app = create(&db);
    let id = app.result["id"].as_str().unwrap();
    let args = cv_args(&db);
    let cv = execute(&db, "create_cv_draft", &args).unwrap();
    let cv_id = cv.result["id"].as_str().unwrap();
    let args = json!({"application_id":id,"note":"Follow up"});
    let summary = describe_pending(&db, "add_application_note", &args).unwrap();
    assert!(summary.summary.contains("Acme"));
    assert_eq!(summary.changes[0].before.as_deref(), Some("original"));
    let out = execute_guarded(&db, "add_application_note", &args, Some(1)).unwrap();
    let a = db.get_application(id).unwrap();
    assert!(a
        .notes
        .contains(&format!("[{}] Follow up", career_core::agent_date())));
    assert!(execute_guarded(&db, "add_application_note", &args, Some(1)).is_err());
    assert!(undo(&db, &out.action_id).unwrap().ok);
    assert_eq!(db.get_application(id).unwrap().notes, "original");
    let args = json!({"application_id":id,"cv_id":cv_id});
    assert!(describe_pending(&db, "link_cv_to_application", &args)
        .unwrap()
        .changes[0]
        .after
        .as_ref()
        .unwrap()
        .contains("Tailored"));
    let out = execute(&db, "link_cv_to_application", &args).unwrap();
    assert_eq!(
        db.get_application(id).unwrap().cv_version_id.as_deref(),
        Some(cv_id)
    );
    assert!(!undo(&db, &cv.action_id).unwrap().ok);
    assert!(undo(&db, &out.action_id).unwrap().ok);
    assert!(db.get_application(id).unwrap().cv_version_id.is_none());
    let mut args = cv_args(&db);
    args["application_id"] = json!(id);
    let out = execute(&db, "create_cv_draft", &args).unwrap();
    assert!(db.get_application(id).unwrap().cv_version_id.is_some());
    assert!(undo(&db, &out.action_id).unwrap().ok);
    assert!(db.get_application(id).unwrap().cv_version_id.is_none());
    let out = execute(&db, "create_cv_draft", &args).unwrap();
    execute(
        &db,
        "add_application_note",
        &json!({"application_id":id,"note":"user changed application"}),
    )
    .unwrap();
    assert!(!undo(&db, &out.action_id).unwrap().ok);
    assert!(db
        .get_cv_version(out.result["id"].as_str().unwrap())
        .is_ok());
}
#[test]
fn all_new_writes_roll_back_if_the_audit_cannot_be_inserted() {
    let db = db();
    let a = create(&db);
    let args = cv_args(&db);
    let cv = execute(&db, "create_cv_draft", &args).unwrap();
    let id = a.result["id"].as_str().unwrap();
    db.connection().execute_batch("CREATE TRIGGER reject_audit BEFORE INSERT ON agent_actions BEGIN SELECT RAISE(ABORT,'test'); END;").unwrap();
    for (name, args) in [
        (
            "propose_fact",
            json!({"kind":"position","fields":{"title":"Draft"}}),
        ),
        ("create_cv_draft", args),
        (
            "link_cv_to_application",
            json!({"application_id":id,"cv_id":cv.result["id"]}),
        ),
        (
            "add_application_note",
            json!({"application_id":id,"note":"Should roll back"}),
        ),
    ] {
        let before = db.export_json().unwrap()["tables"].clone();
        assert!(execute(&db, name, &args).is_err(), "{name}");
        assert_eq!(db.export_json().unwrap()["tables"], before, "{name}");
    }
}
#[test]
fn stats_blocks_match_adr_schema_and_real_counts_and_ui_ids_are_validated() {
    let db = db();
    let a = create(&db);
    let id = a.result["id"].as_str().unwrap();
    db.connection()
        .execute(
            "UPDATE applications SET applied_on=date('now'),status='applied' WHERE id=?1",
            [id],
        )
        .unwrap();
    let out = execute(&db, "application_stats", &json!({})).unwrap();
    assert_eq!(out.result["by_status"]["applied"], 1);
    assert_eq!(out.result["per_week"].as_array().unwrap().len(), 8);
    assert_eq!(
        out.result["per_week"]
            .as_array()
            .unwrap()
            .iter()
            .map(|w| w["count"].as_u64().unwrap())
            .sum::<u64>(),
        1
    );
    assert_eq!(out.blocks.len(), 2);
    for block in &out.blocks {
        assert!(block.valid());
        let v = serde_json::to_value(block).unwrap();
        assert!(v["data_ref"]
            .as_str()
            .unwrap()
            .starts_with("application_stats."));
        if v["type"] == "chart" {
            assert_eq!(v["kind"], "bar");
            assert_eq!(v["series"][0]["values"].as_array().unwrap().len(), 8);
        } else {
            assert_eq!(v["type"], "stats");
            assert_eq!(v["items"].as_array().unwrap().len(), 6);
        }
    }
    assert!(execute(&db, "open_page", &json!({"page":"file:///etc/passwd"})).is_err());
    assert!(execute(&db, "preview_cv", &json!({"cv_id":"missing"})).is_err());
    assert_eq!(
        execute(&db, "open_page", &json!({"page":"inbox"}))
            .unwrap()
            .result["ui_action"]["type"],
        "open_page"
    );
    for p in PLAYBOOKS.iter() {
        assert!(!p.name.is_empty() && !p.description.is_empty() && !p.body.is_empty());
        for name in &p.tools {
            assert!(ToolRegistry::builtin().get(name).is_some());
        }
        assert!(playbook(&p.name).is_some());
    }
    assert!(playbook("untrusted path").is_none());
}
#[test]
fn confirmation_snapshot_tracks_evidence_edits_and_base_cv_and_application_changes() {
    let db = db();
    let args = cv_args(&db);
    let before = confirmation_state(&db, "create_cv_draft", &args).unwrap();
    db.update_achievement(
        args["items"][0]["id"].as_str().unwrap(),
        &career_core::NewAchievement {
            text: "Changed 21%".into(),
            ..Default::default()
        },
    )
    .unwrap();
    assert_ne!(
        before,
        confirmation_state(&db, "create_cv_draft", &args).unwrap()
    );
}

#[test]
fn memory_and_skill_writes_roll_back_when_audit_fails() {
    let db = db();
    db.connection().execute_batch("CREATE TRIGGER fail_audit BEFORE INSERT ON agent_actions BEGIN SELECT RAISE(ABORT,'test'); END;").unwrap();
    assert!(execute(
        &db,
        "remember",
        &json!({"kind":"agent_note","text":"Use concise answers"})
    )
    .is_err());
    assert!(db.memory_list().unwrap().is_empty());
    let folder = std::env::temp_dir().join(format!(
        "ocos-skill-rollback-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let args = json!({"name":"custom","description":"Workflow","tools":[],"body":"Ask the user"});
    assert!(execute_with_skills(&db, "propose_skill", &args, None, Some(&folder)).is_err());
    assert!(!folder.join("proposed/custom.md").exists());
    std::fs::write(folder.join("proposed/broken.md"), "broken").unwrap();
    assert!(skill_decide(&folder, "broken", true).is_err());
    skill_decide(&folder, "broken", false).unwrap();
    assert!(!folder.join("proposed/broken.md").exists());
    std::fs::remove_dir_all(folder).unwrap();
}
