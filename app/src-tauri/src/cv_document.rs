use career_core::{Contact, Profile, ResolvedCv};
use career_pdf::{CvDocument, CvEntry, CvSection};
use serde_json::Value;

fn field<'a>(data: &'a Value, key: &str) -> &'a str {
    data.get(key).and_then(Value::as_str).unwrap_or("").trim()
}

fn join(parts: &[&str], separator: &str) -> String {
    parts
        .iter()
        .copied()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(separator)
}

fn dates(data: &Value, present: &str) -> String {
    let start = field(data, "start_date");
    let end = field(data, "end_date");
    // Undated facts should not acquire an invented current date.
    if start.is_empty() && end.is_empty() {
        return String::new();
    }
    join(&[start, if end.is_empty() { present } else { end }], "–")
}

fn entry(kind: &str, data: &Value, present: &str) -> CvEntry {
    let (title, subtitle, dates) = match kind {
        "positions" => (
            field(data, "title").to_owned(),
            join(
                &[field(data, "organization"), field(data, "location")],
                " · ",
            ),
            dates(data, present),
        ),
        "education" => (
            join(&[field(data, "degree"), field(data, "field")], " · "),
            field(data, "institution").to_owned(),
            dates(data, present),
        ),
        "skills" => (
            field(data, "name").to_owned(),
            field(data, "category").to_owned(),
            String::new(),
        ),
        "languages" => (
            field(data, "name").to_owned(),
            field(data, "proficiency").to_owned(),
            String::new(),
        ),
        "projects" => (
            field(data, "name").to_owned(),
            field(data, "url").to_owned(),
            dates(data, present),
        ),
        "certificates" => (
            field(data, "name").to_owned(),
            field(data, "issuer").to_owned(),
            field(data, "issued_on").to_owned(),
        ),
        _ => (String::new(), String::new(), String::new()),
    };
    let bullets = if kind == "achievements" {
        let text = join(&[field(data, "text"), field(data, "metric")], " · ");
        if text.is_empty() {
            vec![]
        } else {
            vec![text]
        }
    } else if matches!(kind, "positions" | "education" | "projects") {
        field(data, "description")
            .lines()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .collect()
    } else {
        vec![]
    };
    CvEntry {
        title,
        subtitle,
        dates,
        bullets,
    }
}

/// Map already resolved facts, including their overrides, to printable data.
pub(crate) fn to_document(
    resolved: &ResolvedCv,
    profile: Option<&Profile>,
    contacts: &[Contact],
) -> CvDocument {
    let ar = resolved.language == "ar";
    let mut sections = Vec::new();
    if let Some(order) = resolved.section_order.as_array() {
        for kind in order.iter().filter_map(Value::as_str) {
            let title = match (kind, ar) {
                ("positions", true) => "الخبرة المهنية",
                ("education", true) => "التعليم",
                ("skills", true) => "المهارات",
                ("languages", true) => "اللغات",
                ("projects", true) => "المشاريع",
                ("certificates", true) => "الشهادات",
                ("achievements", true) => "الإنجازات",
                ("positions", false) => "Experience",
                ("education", false) => "Education",
                ("skills", false) => "Skills",
                ("languages", false) => "Languages",
                ("projects", false) => "Projects",
                ("certificates", false) => "Certificates",
                ("achievements", false) => "Achievements",
                _ => continue,
            };
            let mut items: Vec<_> = resolved
                .items
                .iter()
                .filter(|item| item.fact_type == kind)
                .collect();
            items.sort_by_key(|item| item.sort_order);
            let entries: Vec<_> = items
                .into_iter()
                .map(|item| entry(kind, &item.data, if ar { "الآن" } else { "Present" }))
                .collect();
            if !entries.is_empty() {
                sections.push(CvSection {
                    kind: kind.to_owned(),
                    title: title.to_owned(),
                    entries,
                });
            }
        }
    }
    CvDocument {
        language: resolved.language.clone(),
        preserve_diacritics: resolved.preserve_diacritics,
        name: profile.map(|p| p.full_name.clone()).unwrap_or_default(),
        headline: profile.map(|p| p.headline.clone()).unwrap_or_default(),
        summary: profile
            .map(|p| p.summary.clone())
            .filter(|s| !s.trim().is_empty()),
        contact: contacts.iter().map(|c| c.value.clone()).collect(),
        sections,
        layout: career_pdf::CvLayout::from_json(&resolved.layout),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use career_core::{
        open_in_memory, NewContact, NewCvVersion, NewPosition, NewProfile, ResolvedCvItem,
        UpdateCvItem,
    };
    use serde_json::json;

    fn resolved(language: &str) -> ResolvedCv {
        ResolvedCv {
            cv_id: "cv".into(),
            name: "Test".into(),
            language: language.into(),
            template_id: "default".into(),
            preserve_diacritics: true,
            layout: json!({"font_size_pt": 11}),
            section_order: json!([
                "positions",
                "education",
                "skills",
                "languages",
                "projects",
                "certificates",
                "achievements"
            ]),
            items: vec![],
        }
    }

    fn add(cv: &mut ResolvedCv, kind: &str, order: i32, data: Value) {
        cv.items.push(ResolvedCvItem {
            fact_type: kind.into(),
            fact_id: format!("{kind}-{order}"),
            sort_order: order,
            data,
        });
    }

    #[test]
    fn maps_all_fact_types_and_description_lines() {
        let mut cv = resolved("en");
        add(
            &mut cv,
            "positions",
            0,
            json!({"title":"Engineer", "organization":"Acme", "location":"Jeddah", "start_date":"2020", "end_date":null, "description":"First\n\n Second "}),
        );
        add(
            &mut cv,
            "education",
            0,
            json!({"degree":"BSc", "field":"CS", "institution":"University", "start_date":"2016", "end_date":"2020"}),
        );
        add(
            &mut cv,
            "skills",
            0,
            json!({"name":"Rust", "category":"Programming"}),
        );
        add(
            &mut cv,
            "languages",
            0,
            json!({"name":"English", "proficiency":"Fluent"}),
        );
        add(
            &mut cv,
            "projects",
            0,
            json!({"name":"App", "url":"https://example.com", "start_date":"2024", "end_date":"2025", "description":"Built it"}),
        );
        add(
            &mut cv,
            "certificates",
            0,
            json!({"name":"Certified", "issuer":"Board", "issued_on":"2023"}),
        );
        add(
            &mut cv,
            "achievements",
            0,
            json!({"text":"Improved delivery", "metric":"20%"}),
        );
        let doc = to_document(&cv, None, &[]);
        assert_eq!(
            doc.sections
                .iter()
                .map(|s| s.title.as_str())
                .collect::<Vec<_>>(),
            [
                "Experience",
                "Education",
                "Skills",
                "Languages",
                "Projects",
                "Certificates",
                "Achievements"
            ]
        );
        let entries: Vec<_> = doc.sections.iter().map(|s| &s.entries[0]).collect();
        assert_eq!(entries[0].title, "Engineer");
        assert_eq!(entries[0].subtitle, "Acme · Jeddah");
        assert_eq!(entries[0].dates, "2020–Present");
        assert_eq!(entries[0].bullets, ["First", "Second"]);
        assert_eq!(entries[1].title, "BSc · CS");
        assert_eq!(entries[1].subtitle, "University");
        assert_eq!(entries[1].dates, "2016–2020");
        assert_eq!(
            (entries[2].title.as_str(), entries[2].subtitle.as_str()),
            ("Rust", "Programming")
        );
        assert_eq!(
            (entries[3].title.as_str(), entries[3].subtitle.as_str()),
            ("English", "Fluent")
        );
        assert_eq!(
            (
                entries[4].title.as_str(),
                entries[4].subtitle.as_str(),
                entries[4].dates.as_str()
            ),
            ("App", "https://example.com", "2024–2025")
        );
        assert_eq!(entries[4].bullets, ["Built it"]);
        assert_eq!(
            (
                entries[5].title.as_str(),
                entries[5].subtitle.as_str(),
                entries[5].dates.as_str()
            ),
            ("Certified", "Board", "2023")
        );
        assert_eq!(entries[6].bullets, ["Improved delivery · 20%"]);
    }

    #[test]
    fn localizes_arabic_sections_and_present() {
        let mut cv = resolved("ar");
        for kind in [
            "positions",
            "education",
            "skills",
            "languages",
            "projects",
            "certificates",
            "achievements",
        ] {
            add(
                &mut cv,
                kind,
                0,
                json!({"start_date":"2020", "end_date":""}),
            );
        }
        let doc = to_document(&cv, None, &[]);
        assert_eq!(
            doc.sections
                .iter()
                .map(|s| s.title.as_str())
                .collect::<Vec<_>>(),
            [
                "الخبرة المهنية",
                "التعليم",
                "المهارات",
                "اللغات",
                "المشاريع",
                "الشهادات",
                "الإنجازات"
            ]
        );
        assert_eq!(doc.sections[0].entries[0].dates, "2020–الآن");
        assert_eq!(doc.language, "ar");
        assert!(doc.preserve_diacritics);
    }

    #[test]
    fn respects_section_order_item_order_and_skips_empty_sections() {
        let mut cv = resolved("en");
        cv.section_order = json!(["skills", "positions", "education"]);
        add(&mut cv, "skills", 10, json!({"name":"Second"}));
        add(&mut cv, "skills", -1, json!({"name":"First"}));
        add(&mut cv, "positions", 0, json!({"title":"Job"}));
        add(&mut cv, "projects", 0, json!({"name":"Omitted"}));
        let doc = to_document(&cv, None, &[]);
        assert_eq!(doc.sections.len(), 2);
        assert_eq!(doc.sections[0].title, "Skills");
        assert_eq!(doc.sections[0].entries[0].title, "First");
        assert_eq!(doc.sections[0].entries[1].title, "Second");
        assert!(doc.sections[1].entries[0].dates.is_empty());
    }

    #[test]
    fn maps_profile_contacts_and_missing_optional_fields() {
        let db = open_in_memory().unwrap();
        let profile = db
            .upsert_profile(&NewProfile {
                full_name: Some("Name".into()),
                headline: Some("Headline".into()),
                summary: Some("Summary".into()),
                ..Default::default()
            })
            .unwrap();
        let contact = db
            .create_contact(&NewContact {
                kind: "email".into(),
                value: "a@example.com".into(),
                label: None,
            })
            .unwrap();
        let mut cv = resolved("en");
        cv.preserve_diacritics = false;
        let doc = to_document(&cv, Some(&profile), &[contact]);
        assert_eq!(doc.name, "Name");
        assert_eq!(doc.headline, "Headline");
        assert_eq!(doc.summary.as_deref(), Some("Summary"));
        assert_eq!(doc.contact, ["a@example.com"]);
        assert!(!doc.preserve_diacritics);
        let empty = to_document(&cv, None, &[]);
        assert!(empty.name.is_empty() && empty.headline.is_empty() && empty.sections.is_empty());
        assert!(empty.summary.is_none());
    }

    #[test]
    fn resolved_overrides_reach_document_and_hidden_items_are_excluded() {
        let db = open_in_memory().unwrap();
        let cv = db
            .create_cv_version(&NewCvVersion {
                name: "CV".into(),
                language: "en".into(),
                template_id: None,
                section_order: None,
                preserve_diacritics: None,
                layout: None,
            })
            .unwrap();
        let visible = db
            .create_position(&NewPosition {
                title: "Original".into(),
                ..Default::default()
            })
            .unwrap();
        let hidden = db
            .create_position(&NewPosition {
                title: "Hidden".into(),
                ..Default::default()
            })
            .unwrap();
        let item = db.add_cv_item(&cv.id, "positions", &visible.id, 0).unwrap();
        db.set_cv_item_override(&item.id, json!({"title":"Override"}))
            .unwrap();
        let item = db.add_cv_item(&cv.id, "positions", &hidden.id, 1).unwrap();
        db.update_cv_item(
            &item.id,
            &UpdateCvItem {
                hidden: Some(true),
                sort_order: None,
            },
        )
        .unwrap();
        let resolved = db.resolve_cv(&cv.id).unwrap();
        assert_eq!(resolved.items.len(), 1);
        let doc = to_document(&resolved, None, &[]);
        assert_eq!(doc.sections[0].entries.len(), 1);
        assert_eq!(doc.sections[0].entries[0].title, "Override");
    }
}
#[cfg(test)]
mod draft_output_tests {
    use super::*;
    use career_core::{open_in_memory, NewCvVersion};
    use serde_json::json;
    #[test]
    fn drafts_never_enter_pdf_or_preview_documents() {
        let db = open_in_memory().unwrap();
        let cv = db
            .create_cv_version(&NewCvVersion {
                name: "Draft isolation".into(),
                language: "en".into(),
                template_id: None,
                section_order: None,
                preserve_diacritics: None,
                layout: None,
            })
            .unwrap();
        for kind in career_core::FACT_KINDS {
            let fields = match *kind {
                "position" => json!({"title":"DRAFT-PRIVATE"}),
                "achievement" => json!({"text":"DRAFT-PRIVATE"}),
                "education" => json!({"institution":"DRAFT-PRIVATE"}),
                _ => json!({"name":"DRAFT-PRIVATE"}),
            };
            let fact = db.propose_fact(kind, fields).unwrap();
            let id = fact["id"].as_str().unwrap();
            db.connection().execute("INSERT INTO cv_items(id,cv_id,fact_type,fact_id,sort_order,created_at,updated_at) VALUES(?1,?2,?3,?1,0,'now','now')",[id,&cv.id,career_core::fact_table(kind).unwrap()]).unwrap();
        }
        let resolved = db.resolve_cv(&cv.id).unwrap();
        let document = to_document(&resolved, None, &[]);
        assert!(document.sections.is_empty());
        assert!(!serde_json::to_string(&document)
            .unwrap()
            .contains("DRAFT-PRIVATE"));
        let template = career_pdf::find_template(None, "ats").unwrap();
        assert!(career_pdf::render_pdf(&document, &template)
            .unwrap()
            .starts_with(b"%PDF-"));
        let pages = career_pdf::render_svg_pages(&document, &template).unwrap();
        assert!(!pages.is_empty());
        assert!(pages.iter().all(|p| !p.contains("DRAFT-PRIVATE")));
    }
}
