use career_core::{
    context::{career_context, ContextMode},
    *,
};
use serde_json::{json, Value};
fn cv(db: &Db) -> CvVersion {
    db.create_cv_version(&NewCvVersion {
        name: "Test".into(),
        language: "en".into(),
        template_id: None,
        section_order: None,
        preserve_diacritics: None,
        layout: None,
    })
    .unwrap()
}
fn draft(db: &Db, kind: &str) -> Value {
    let fields = match kind {
        "position" => json!({"title":"DRAFT-SECRET","description":"DRAFT-SECRET"}),
        "achievement" => json!({"text":"DRAFT-SECRET"}),
        "education" => json!({"institution":"DRAFT-SECRET"}),
        _ => json!({"name":"DRAFT-SECRET"}),
    };
    db.propose_fact(kind, fields).unwrap()
}
#[test]
fn every_draft_kind_is_visible_only_in_kb_and_inbox_until_approval() {
    let db = open_in_memory().unwrap();
    let cv = cv(&db);
    for kind in FACT_KINDS {
        let v = draft(&db, kind);
        let id = v["id"].as_str().unwrap();
        assert_eq!(v["status"], "draft");
        assert_eq!(v["source"], "agent:app");
        assert!(!v["source_detail"].as_str().unwrap().is_empty());
        assert!(db
            .add_cv_item(&cv.id, fact_table(kind).unwrap(), id, 0)
            .is_err());
        // Existing/stale membership (or restored backup) must also be safe at resolution time.
        db.connection().execute("INSERT INTO cv_items(id,cv_id,fact_type,fact_id,sort_order,created_at,updated_at) VALUES(?1,?2,?3,?1,0,'now','now')",rusqlite::params![id,cv.id,fact_table(kind).unwrap()]).unwrap();
    }
    assert_eq!(db.inbox_list().unwrap().len(), 7);
    assert_eq!(db.list_positions().unwrap().len(), 1);
    for mode in [ContextMode::None, ContextMode::Profile, ContextMode::All] {
        assert!(!career_context(&db, mode)
            .unwrap()
            .text
            .contains("DRAFT-SECRET"));
    }
    assert!(db.resolve_cv(&cv.id).unwrap().items.is_empty());
    let skill = db.list_skills().unwrap().remove(0);
    let edited = db
        .update_skill(
            &skill.id,
            &NewSkill {
                name: "Edited draft".into(),
                ..Default::default()
            },
        )
        .unwrap();
    assert_eq!(edited.status, "draft");
    assert_eq!(edited.revision, skill.revision + 1);
    for item in db.inbox_list().unwrap() {
        db.inbox_decide(&item.kind, &item.id, true).unwrap();
        let v = db.fact(&item.kind, &item.id).unwrap().unwrap();
        assert_eq!(v["status"], "verified");
        assert!(v["revision"].as_i64().unwrap() > 1);
    }
    assert_eq!(db.resolve_cv(&cv.id).unwrap().items.len(), 7);
    assert!(db.inbox_list().unwrap().is_empty());
    assert!(career_context(&db, ContextMode::All)
        .unwrap()
        .text
        .contains("DRAFT-SECRET"));
    let v = draft(&db, "position");
    db.inbox_decide("position", v["id"].as_str().unwrap(), false)
        .unwrap();
    assert!(db
        .fact("position", v["id"].as_str().unwrap())
        .unwrap()
        .is_none());
    assert!(db.inbox_decide("position", "missing", true).is_err());
}
#[test]
fn linked_draft_skill_does_not_leak_through_verified_position() {
    let db = open_in_memory().unwrap();
    let p = db
        .create_position(&NewPosition {
            title: "Engineer".into(),
            ..Default::default()
        })
        .unwrap();
    let s = draft(&db, "skill");
    db.link_position_skill(&p.id, s["id"].as_str().unwrap())
        .unwrap();
    assert!(!career_context(&db, ContextMode::All)
        .unwrap()
        .text
        .contains("DRAFT-SECRET"));
}
#[test]
fn validator_numbers_years_percentages_names_and_digit_normalization() {
    for (claim, evidence, ok, unsupported) in [
        (
            "Increased revenue by 20% in 2024 at Acme",
            "Acme revenue 20% 2024",
            true,
            vec![],
        ),
        (
            "Increased revenue by 21% in 2025 at OtherCo",
            "Acme revenue 20% 2024",
            false,
            vec!["21%", "2025", "OtherCo"],
        ),
        ("20", "120 2020", false, vec!["20"]),
        ("-20%", "20%", false, vec!["-20%"]),
        ("20 %", "\u{0662}\u{0660}\u{066a}", true, vec![]),
        ("iPhone", "iPad", false, vec!["iPhone"]),
        ("3.5%", "\u{0663}\u{066b}\u{0665}\u{066a}", true, vec![]),
        ("3.5%", "13.5%", false, vec!["3.5%"]),
        ("20%", "20", false, vec!["20%"]),
        ("20% 2024", "٢٠٪ ٢٠٢٤", true, vec![]),
        ("٢٠٪ ٢٠٢٤", "20% 2024", true, vec![]),
        (
            "حققت زيادة بنسبة ٢٠٪ في شركة أرامكو عام ٢٠٢٤",
            "شركة أرامكو 20% 2024",
            true,
            vec![],
        ),
        ("شركة سابك ٢٠٢٥", "شركة أرامكو 2024", false, vec!["2025"]),
        (
            "Built Microsoft Azure using Rust",
            "Microsoft Azure Rust",
            true,
            vec![],
        ),
        (
            "Built Microsoft Azure using Rust",
            "Microsoft Rust",
            false,
            vec!["Azure"],
        ),
        ("Acme Acme", "none", false, vec!["Acme"]),
        (
            "Delivered 15 projects",
            "Delivered 15 projects",
            true,
            vec![],
        ),
    ] {
        let c = validate_claim(claim, &[Some(evidence.into())]);
        assert_eq!(c.ok, ok, "{claim}");
        assert_eq!(c.unsupported, unsupported, "{claim}");
        assert!(c.evidence_ok);
    }
    for evidence in [vec![], vec![None], vec![Some("20% Acme".into()), None]] {
        let c = validate_claim("Acme 20%", &evidence);
        assert!(!c.evidence_ok);
        assert!(!c.ok);
    }
}

#[test]
fn arabic_claims_check_known_entities_without_flagging_ordinary_words() {
    let db = open_in_memory().unwrap();
    let position = db
        .create_position(&NewPosition {
            title: "مهندس برمجيات".into(),
            organization: Some("شركة أرامكو".into()),
            description: Some("تحسين الأداء بنسبة 20% عام 2024".into()),
            ..Default::default()
        })
        .unwrap();
    db.create_position(&NewPosition {
        title: "مدير".into(),
        organization: Some("شركة سابك".into()),
        ..Default::default()
    })
    .unwrap();
    db.create_education(&NewEducation {
        institution: "جامعة الملك سعود".into(),
        ..Default::default()
    })
    .unwrap();
    db.create_certificate(&NewCertificate {
        name: "شهادة".into(),
        issuer: Some("هيئة الاتصالات".into()),
        ..Default::default()
    })
    .unwrap();
    db.create_application(
        &serde_json::from_value(json!({"company":"شركة الاتصالات السعودية","status":"saved"}))
            .unwrap(),
    )
    .unwrap();
    db.create_project(&NewProject {
        name: "منصة رؤية".into(),
        ..Default::default()
    })
    .unwrap();
    let make = |text: &str| {
        db.create_cv_draft(&CvDraftInput {
            name: "Arabic CV".into(),
            language: "ar".into(),
            base_cv_id: None,
            application_id: None,
            items: vec![DraftItem {
                kind: "position".into(),
                id: position.id.clone(),
            }],
            claims: vec![ClaimInput {
                item_kind: "position".into(),
                item_id: position.id.clone(),
                text: text.into(),
                evidence: vec![Evidence {
                    kind: "position".into(),
                    id: position.id.clone(),
                    title: String::new(),
                    revision: 0,
                }],
            }],
        })
        .unwrap()
    };
    for text in [
        "ساهمت في تحسين تجربة المستخدم وتسريع معالجة الطلبات بنسبة ٢٠٪ عام ٢٠٢٤ لدى شركة أرامكو",
        "قدت مبادرات مبتكرة في شَرِكَة ارامكو وحسنت موثوقية الخدمات",
    ] {
        let cv = make(text);
        let checks = &db.cv_claims_list(&cv.id).unwrap()[0].checks;
        assert!(checks.ok, "{text}: {:?}", checks.unsupported);
    }
    for entity in [
        "شركة سابك",
        "جامعة الملك سعود",
        "هيئة الاتصالات",
        "شركة الاتصالات السعودية",
        "منصة رؤية",
    ] {
        let cv = make(&format!("عملت لدى {entity}"));
        let claims = db.cv_claims_list(&cv.id).unwrap();
        assert!(!claims[0].checks.ok);
        assert!(
            claims[0].checks.unsupported.iter().any(|s| s == entity),
            "{entity}"
        );
    }
    let cv = make("رفعت الأداء بنسبة ٣٥٪ عام ٢٠٢٥ لدى شركة سابك");
    let claims = db.cv_claims_list(&cv.id).unwrap();
    for value in ["35%", "2025", "شركة سابك"] {
        assert!(
            claims[0].checks.unsupported.contains(&value.into()),
            "{value}"
        );
    }
    // Unknown Arabic words/names are deliberately outside this lexical heuristic.
    assert!(
        validate_claim(
            "قدت مبادرة لتطوير حلول مبتكرة",
            &[Some("هندسة البرمجيات".into())]
        )
        .ok
    );
}
fn claim_draft(db: &Db, evidence: Vec<Value>) -> (CvVersion, String) {
    let fact = db
        .create_achievement(&NewAchievement {
            text: "Increased revenue by 20% at Acme in 2024".into(),
            ..Default::default()
        })
        .unwrap();
    let evidence = if evidence.is_empty() {
        vec![json!({"kind":"achievement","id":fact.id})]
    } else {
        evidence
    };
    let input: CvDraftInput=serde_json::from_value(json!({"name":"Tailored","language":"en","items":[{"kind":"achievement","id":fact.id}],"claims":[{"item_kind":"achievement","item_id":fact.id,"text":"Delivered 20% at Acme in 2024","evidence":evidence}]})).unwrap();
    let cv = db.create_cv_draft(&input).unwrap();
    (cv, fact.id)
}
#[test]
fn claim_decisions_revalidate_edits_and_evidence_and_only_accepted_overrides_render() {
    let db = open_in_memory().unwrap();
    let (cv, id) = claim_draft(&db, vec![]);
    assert_eq!(cv.origin, "agent");
    let claim = db.cv_claims_list(&cv.id).unwrap().remove(0);
    assert!(claim.checks.ok);
    assert_eq!(claim.status, "pending");
    assert_eq!(claim.evidence[0].revision, 1);
    assert!(db.resolve_cv(&cv.id).unwrap().items[0].data["text"]
        .as_str()
        .unwrap()
        .starts_with("Increased"));
    assert!(db
        .cv_claim_decide(&claim.id, true, Some("Delivered 99% at Acme"))
        .is_err());
    assert_eq!(db.cv_claims_list(&cv.id).unwrap()[0].text, claim.text);
    let accepted = db
        .cv_claim_decide(&claim.id, true, Some("Delivered 20% at Acme"))
        .unwrap();
    assert!(accepted.checks.ok);
    assert_eq!(
        db.resolve_cv(&cv.id).unwrap().items[0].data["text"],
        accepted.text
    );
    assert!(db.list_agent_actions(50).unwrap().is_empty());
    db.cv_claim_decide(&claim.id, false, None).unwrap();
    assert!(db.resolve_cv(&cv.id).unwrap().items[0].data["text"]
        .as_str()
        .unwrap()
        .starts_with("Increased"));
    db.cv_claim_decide(&claim.id, true, None).unwrap();
    db.update_achievement(
        &id,
        &NewAchievement {
            text: "No measured results".into(),
            ..Default::default()
        },
    )
    .unwrap();
    assert!(!db.cv_claims_list(&cv.id).unwrap()[0].checks.evidence_ok);
    assert_eq!(
        db.resolve_cv(&cv.id).unwrap().items[0].data["text"],
        "No measured results"
    );
    assert!(db.cv_claim_decide(&claim.id, true, None).is_err());
}
#[test]
fn missing_deleted_and_draft_evidence_are_invalid() {
    let db = open_in_memory().unwrap();
    let d = draft(&db, "skill");
    let gone = db
        .create_skill(&NewSkill {
            name: "Acme 20% 2024".into(),
            ..Default::default()
        })
        .unwrap();
    db.soft_delete_skill(&gone.id).unwrap();
    for id in ["missing", d["id"].as_str().unwrap(), &gone.id] {
        let (cv, _) = claim_draft(&db, vec![json!({"kind":"skill","id":id})]);
        let claim = db.cv_claims_list(&cv.id).unwrap().remove(0);
        assert!(!claim.checks.evidence_ok);
        assert!(!claim.checks.ok);
        assert!(db.cv_claim_decide(&claim.id, true, None).is_err());
    }
}
#[test]
fn new_schema_backup_round_trip_and_real_v3_defaults() {
    let db = open_in_memory().unwrap();
    for kind in FACT_KINDS {
        draft(&db, kind);
    }
    let (cv, _) = claim_draft(&db, vec![]);
    let c = db.cv_claims_list(&cv.id).unwrap().remove(0);
    db.cv_claim_decide(&c.id, true, None).unwrap();
    let exported = db.export_json().unwrap();
    assert_eq!(exported["schema_version"], 5);
    let fresh = open_in_memory().unwrap();
    fresh.import_json(&exported).unwrap();
    assert_eq!(fresh.export_json().unwrap()["tables"], exported["tables"]);
    assert_eq!(
        fresh.resolve_cv(&cv.id).unwrap(),
        db.resolve_cv(&cv.id).unwrap()
    );
    let mut older = exported;
    older["schema_version"] = json!(3);
    let tables = older["tables"].as_object_mut().unwrap();
    tables.remove("cv_claims");
    for kind in FACT_KINDS {
        for row in tables[fact_table(kind).unwrap()].as_array_mut().unwrap() {
            for col in ["status", "source", "source_detail", "revision"] {
                row.as_object_mut().unwrap().remove(col);
            }
        }
    }
    for row in tables["cv_versions"].as_array_mut().unwrap() {
        row.as_object_mut().unwrap().remove("origin");
        row.as_object_mut().unwrap().remove("revision");
    }
    fresh.import_json(&older).unwrap();
    assert!(fresh.inbox_list().unwrap().is_empty());
    for kind in FACT_KINDS {
        let rows = fresh.export_json().unwrap()["tables"][fact_table(kind).unwrap()].clone();
        for row in rows.as_array().unwrap() {
            assert_eq!(row["status"], "verified");
            assert_eq!(row["source"], "user");
            assert!(row["source_detail"].is_null());
            assert_eq!(row["revision"], 1);
        }
    }
    assert!(fresh.cv_claims_list(&cv.id).unwrap().is_empty());
    assert_eq!(fresh.get_cv_version(&cv.id).unwrap().origin, "user");
    assert_eq!(fresh.get_cv_version(&cv.id).unwrap().revision, 1);
}
#[test]
fn duplicate_preserves_claims_and_their_accepted_text_independently() {
    let db = open_in_memory().unwrap();
    let (cv, _) = claim_draft(&db, vec![]);
    let claim = db.cv_claims_list(&cv.id).unwrap().remove(0);
    db.cv_claim_decide(&claim.id, true, None).unwrap();
    let copy = db.duplicate_cv_version(&cv.id, "Copy").unwrap();
    let copied = db.cv_claims_list(&copy.id).unwrap().remove(0);
    assert_ne!(copied.id, claim.id);
    assert_eq!(copied.status, "accepted");
    assert_eq!(
        db.resolve_cv(&copy.id).unwrap().items,
        db.resolve_cv(&cv.id).unwrap().items
    );
    db.cv_claim_decide(&copied.id, false, None).unwrap();
    assert_ne!(
        db.resolve_cv(&copy.id).unwrap().items,
        db.resolve_cv(&cv.id).unwrap().items
    );
}
#[test]
fn unavailable_claim_target_can_still_be_rejected() {
    let db = open_in_memory().unwrap();
    let (cv, id) = claim_draft(&db, vec![]);
    let claim = db.cv_claims_list(&cv.id).unwrap().remove(0);
    db.soft_delete_achievement(&id).unwrap();
    assert!(db.cv_claim_decide(&claim.id, true, None).is_err());
    assert_eq!(
        db.cv_claim_decide(&claim.id, false, None).unwrap().status,
        "rejected"
    );
    assert!(!validate_claim(" ", &[Some("Acme".into())]).ok);
}
