use super::*;
use career_core::{fact_title, CvDraftInput, FACT_KINDS};

pub(super) fn tools() -> Vec<Tool> {
    let reference = schema(
        json!({"kind":{"type":"string","enum":["position","achievement","skill","project","education","certificate","language","positions","achievements","skills","projects","certificates","languages"]},"id":string(100)}),
        &["kind", "id"],
    );
    let mut claim = schema(
        json!({"item_kind":reference["properties"]["kind"],"item_id":string(100),"text":string(2000),"evidence":{"type":"array","maxItems":30,"items":reference}}),
        &["item_kind", "item_id", "text", "evidence"],
    );
    claim["properties"]["evidence"]["minItems"] = json!(1);
    let mut variants = Vec::new();
    for kind in FACT_KINDS {
        let (required, fields): (&[&str], &[&str]) = match *kind {
            "position" => (
                &["title"],
                &[
                    "title",
                    "organization",
                    "location",
                    "start_date",
                    "end_date",
                    "description",
                    "lang",
                ],
            ),
            "achievement" => (&["text"], &["text", "metric", "position_id", "project_id"]),
            "skill" => (&["name"], &["name", "category", "level"]),
            "project" => (
                &["name"],
                &[
                    "name",
                    "description",
                    "url",
                    "start_date",
                    "end_date",
                    "position_id",
                ],
            ),
            "education" => (
                &["institution"],
                &[
                    "institution",
                    "degree",
                    "field",
                    "start_date",
                    "end_date",
                    "description",
                    "lang",
                ],
            ),
            "certificate" => (
                &["name"],
                &[
                    "name",
                    "issuer",
                    "issued_on",
                    "expires_on",
                    "credential_url",
                ],
            ),
            _ => (&["name"], &["name", "proficiency"]),
        };
        let props = fields
            .iter()
            .map(|k| {
                let mut s = string(if *k == "description" || *k == "text" {
                    2000
                } else {
                    500
                });
                if !required.contains(k) {
                    s["type"] = json!(["string", "null"]);
                }
                if *k == "lang" {
                    s["enum"] = json!(["ar", "en", null])
                }
                ((*k).to_owned(), s)
            })
            .collect::<serde_json::Map<_, _>>();
        variants.push(schema(
            json!({"kind":{"type":"string","enum":[kind]},"fields":schema(json!(props),required)}),
            &["kind", "fields"],
        ));
    }
    let proposal = json!({"type":"object","oneOf":variants});
    vec![
        tool(
            "get_fact",
            "Read one verified career fact.",
            schema(
                json!({"kind":reference["properties"]["kind"],"id":string(100)}),
                &["kind", "id"],
            ),
            Risk::Read,
            "agent.get_fact",
        ),
        tool(
            "propose_fact",
            "Propose a draft fact for user review in the Inbox.",
            proposal,
            Risk::Write,
            "agent.propose_fact",
        ),
        tool(
            "list_cvs",
            "List available CV versions.",
            schema(json!({}), &[]),
            Risk::Read,
            "agent.list_cvs",
        ),
        tool(
            "get_cv",
            "Read a CV with resolved verified facts and fact ids.",
            schema(json!({"cv_id":string(100)}), &["cv_id"]),
            Risk::Read,
            "agent.get_cv",
        ),
        tool(
            "application_stats",
            "Compute application counts by status and the last eight weeks.",
            schema(json!({}), &[]),
            Risk::Read,
            "agent.application_stats",
        ),
        tool(
            "create_cv_draft",
            "Create an evidence-backed CV draft with pending claims after confirmation.",
            schema(
                json!({"name":string(200),"language":{"type":"string","enum":["ar","en"]},"base_cv_id":string(100),"application_id":string(100),"items":{"type":"array","maxItems":100,"items":reference},"claims":{"type":"array","maxItems":100,"items":claim}}),
                &["name", "language", "items", "claims"],
            ),
            Risk::Write,
            "agent.create_cv_draft",
        ),
        tool(
            "link_cv_to_application",
            "Link a CV to a tracked application after confirmation.",
            schema(
                json!({"application_id":string(100),"cv_id":string(100)}),
                &["application_id", "cv_id"],
            ),
            Risk::Write,
            "agent.link_cv_to_application",
        ),
        tool(
            "add_application_note",
            "Append a dated note to an application after confirmation.",
            schema(
                json!({"application_id":string(100),"note":string(2000)}),
                &["application_id", "note"],
            ),
            Risk::Write,
            "agent.add_application_note",
        ),
        tool(
            "open_page",
            "Navigate to an application page.",
            schema(
                json!({"page":{"type":"string","enum":["cvs","applications","knowledge","experience","settings","assistant","inbox"]}}),
                &["page"],
            ),
            Risk::Read,
            "agent.open_page",
        ),
        tool(
            "preview_cv",
            "Open a CV preview.",
            schema(json!({"cv_id":string(100)}), &["cv_id"]),
            Risk::Read,
            "agent.preview_cv",
        ),
    ]
}
fn tool(
    name: &'static str,
    description: &'static str,
    input_schema: Value,
    risk: Risk,
    label_key: &'static str,
) -> Tool {
    Tool {
        name,
        description,
        input_schema,
        risk,
        label_key,
    }
}
fn change(field: &str, before: Option<String>, after: String) -> Change {
    Change {
        field: field.into(),
        before,
        after: Some(after),
    }
}
fn resolved_refs(db: &Db, values: &[Value]) -> Result<String> {
    values
        .iter()
        .map(|v| {
            let fact = db.fact(text(v, "kind"), text(v, "id"))?;
            Ok(format!(
                "{}: {} [{}]",
                text(v, "kind"),
                fact.as_ref()
                    .map(fact_title)
                    .unwrap_or_else(|| "unavailable".into()),
                text(v, "id")
            ))
        })
        .collect::<Result<Vec<_>>>()
        .map(|v| v.join("\n"))
}
pub(super) fn describe(db: &Db, name: &str, args: &Value) -> Result<PendingSummary> {
    let mut changes = Vec::new();
    let summary = match name {
        "propose_fact" => {
            let title = fact_title(&args["fields"]);
            for (k, v) in args["fields"].as_object().into_iter().flatten() {
                let after = if k == "position_id" || k == "project_id" {
                    let kind = if k == "position_id" {
                        "position"
                    } else {
                        "project"
                    };
                    let fact = db
                        .fact(kind, v.as_str().unwrap_or(""))?
                        .ok_or(Error::Conflict)?;
                    format!("{} [{}]", fact_title(&fact), v.as_str().unwrap_or(""))
                } else {
                    v.as_str().unwrap_or("").into()
                };
                changes.push(change(k, None, after));
            }
            changes.push(change("status", None, "draft".into()));
            changes.push(change("source", None, "agent:app".into()));
            format!("Propose {}: {}", text(args, "kind"), title)
        }
        "create_cv_draft" => {
            let input: CvDraftInput = serde_json::from_value(args.clone())?;
            changes.push(change("name", None, input.name.clone()));
            changes.push(change("language", None, input.language.clone()));
            changes.push(change(
                "items",
                None,
                resolved_refs(db, args["items"].as_array().ok_or(Error::UnknownTool)?)?,
            ));
            for claim in args["claims"].as_array().into_iter().flatten() {
                let target = db.verified_fact(text(claim, "item_kind"), text(claim, "item_id"))?;
                let evidence =
                    resolved_refs(db, claim["evidence"].as_array().ok_or(Error::UnknownTool)?)?;
                changes.push(change(
                    &format!("claim: {}", fact_title(&target)),
                    ["text", "description", "name"]
                        .iter()
                        .find_map(|k| target[k].as_str())
                        .map(str::to_owned),
                    format!("{}\nEvidence: {}", text(claim, "text"), evidence),
                ));
            }
            if let Some(base) = input.base_cv_id {
                let cv = db.get_cv_version(&base)?;
                changes.push(change("base_cv", None, cv.name));
            }
            if let Some(id) = input.application_id {
                let a = db.get_application(&id)?;
                let before = a
                    .cv_version_id
                    .as_deref()
                    .map(|id| db.get_cv_version(id).map(|cv| cv.name))
                    .transpose()?;
                changes.push(change("application_cv", before, input.name.clone()));
                changes.push(change(
                    "cv_snapshot",
                    a.cv_snapshot_json.clone(),
                    "cleared".into(),
                ));
                changes.push(change(
                    "application",
                    None,
                    format!("{} — {}", a.company, a.role),
                ));
            }
            format!("Create CV draft: {}", input.name)
        }
        "link_cv_to_application" | "add_application_note" => {
            let a = db.get_application(text(args, "application_id"))?;
            if name == "link_cv_to_application" {
                let cv = db.get_cv_version(text(args, "cv_id"))?;
                let before = a
                    .cv_version_id
                    .as_deref()
                    .map(|id| db.get_cv_version(id).map(|c| c.name))
                    .transpose()?;
                changes.push(change("cv", before, cv.name));
                changes.push(change(
                    "cv_snapshot",
                    a.cv_snapshot_json.clone(),
                    "cleared".into(),
                ));
            } else {
                changes.push(change(
                    "notes",
                    Some(a.notes.clone()),
                    dated_note(&a, text(args, "note")),
                ));
            }
            format!(
                "{}: {} — {}",
                if name == "link_cv_to_application" {
                    "Link CV"
                } else {
                    "Add note"
                },
                a.company,
                a.role
            )
        }
        _ => return Err(Error::UnknownTool),
    };
    Ok(PendingSummary { summary, changes })
}
fn dated_note(a: &Application, note: &str) -> String {
    format!(
        "{}{}[{}] {}",
        a.notes,
        if a.notes.is_empty() { "" } else { "\n" },
        utc_date(),
        note
    )
}
fn utc_date() -> String {
    // Core clock helper is intentionally the shared source for dates.
    career_core::agent_date()
}
pub(super) fn execute_extra(
    db: &Db,
    name: &str,
    args: &Value,
    revision: Option<i64>,
    undo: &mut Option<UndoRecord>,
) -> Result<Value> {
    Ok(match name {
        "get_fact" => db.verified_fact(text(args, "kind"), text(args, "id"))?,
        "propose_fact" => {
            let fact = db.propose_fact(text(args, "kind"), args["fields"].clone())?;
            *undo = Some(UndoRecord::Proposal {
                kind: text(args, "kind").into(),
                id: fact["id"].as_str().unwrap().into(),
                revision: fact["revision"].as_i64().unwrap(),
            });
            fact
        }
        "list_cvs" => json!(db.list_cv_versions()?),
        "get_cv" => json!(db.resolve_cv(text(args, "cv_id"))?),
        "application_stats" => db.application_stats()?,
        "create_cv_draft" => {
            let input: CvDraftInput = serde_json::from_value(args.clone())?;
            let application = input
                .application_id
                .as_deref()
                .map(|id| db.get_application(id))
                .transpose()?;
            if application
                .as_ref()
                .is_some_and(|a| revision.is_some_and(|r| r != a.revision))
            {
                return Err(Error::Conflict);
            }
            let cv = db.create_cv_draft(&input)?;
            let application_revision = application
                .as_ref()
                .map(|a| db.get_application(&a.id).map(|a| a.revision))
                .transpose()?;
            *undo = Some(UndoRecord::CvCreated {
                id: cv.id.clone(),
                revision: cv.revision,
                application: application.map(Box::new),
                application_revision,
            });
            json!(cv)
        }
        "link_cv_to_application" => {
            let a = db.get_application(text(args, "application_id"))?;
            if !db.link_cv_to_application(&a.id, text(args, "cv_id"), revision)? {
                return Err(Error::Conflict);
            }
            let after = db.get_application(&a.id)?;
            *undo = Some(UndoRecord::Link {
                before: Box::new(a),
                revision: after.revision,
            });
            compact_application(&after)
        }
        "add_application_note" => {
            let a = db.get_application(text(args, "application_id"))?;
            if !db.update_application_if_revision(
                &a.id,
                revision.unwrap_or(a.revision),
                &a.status,
                &dated_note(&a, text(args, "note")),
            )? {
                return Err(Error::Conflict);
            }
            let after = db.get_application(&a.id)?;
            *undo = Some(UndoRecord::Updated {
                before: Box::new(a),
                revision: after.revision,
            });
            compact_application(&after)
        }
        "open_page" => json!({"ui_action":{"type":"open_page","page":args["page"]}}),
        "preview_cv" => {
            db.get_cv_version(text(args, "cv_id"))?;
            json!({"ui_action":{"type":"preview_cv","cv_id":args["cv_id"]}})
        }
        _ => return Err(Error::UnknownTool),
    })
}
/// Snapshot every row shown in a confirmation, including evidence revisions.
/// Comparing this snapshot on resume prevents stale confirmations across all write tools.
pub fn confirmation_state(db: &Db, name: &str, args: &Value) -> Result<Value> {
    let mut rows = Vec::new();
    match name {
        "update_application_status" => rows.push(json!(db.get_application(text(args, "id"))?)),
        "add_application_note" | "link_cv_to_application" => {
            rows.push(json!(db.get_application(text(args, "application_id"))?));
            if name == "link_cv_to_application" {
                rows.push(json!(db.get_cv_version(text(args, "cv_id"))?));
            }
        }
        "create_cv_draft" => {
            let input: CvDraftInput = serde_json::from_value(args.clone())?;
            if let Some(id) = input.application_id {
                rows.push(json!(db.get_application(&id)?));
            }
            if let Some(id) = input.base_cv_id {
                rows.push(json!(db.get_cv_version(&id)?));
            }
            for item in input.items {
                rows.push(db.verified_fact(&item.kind, &item.id)?);
            }
            for claim in input.claims {
                for e in claim.evidence {
                    rows.push(json!(db.fact(&e.kind, &e.id)?));
                }
            }
        }
        "propose_fact" => {
            for (field, kind) in [("position_id", "position"), ("project_id", "project")] {
                if let Some(id) = args["fields"][field].as_str() {
                    rows.push(db.fact(kind, id)?.ok_or(Error::Conflict)?);
                }
            }
        }
        _ => {}
    }
    Ok(json!(rows))
}
