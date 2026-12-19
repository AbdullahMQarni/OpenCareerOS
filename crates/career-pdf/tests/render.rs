use career_pdf::{builtin_templates, find_template, render_pdf, CvDocument, RenderError, Template};

fn ats() -> Template {
    find_template(None, "ats").unwrap()
}

fn fixture(arabic: bool) -> CvDocument {
    serde_json::from_str(if arabic {
        include_str!("fixtures/ar.json")
    } else {
        include_str!("fixtures/en.json")
    })
    .unwrap()
}

fn assert_pdf(doc: &CvDocument) {
    let bytes = render_pdf(doc, &ats()).expect("CV should render");
    assert!(bytes.starts_with(b"%PDF-"));
    assert!(bytes.len() > 1024, "PDF is only {} bytes", bytes.len());
}

#[test]
fn every_builtin_template_renders_arabic_and_english() {
    for template in builtin_templates() {
        for arabic in [true, false] {
            let doc = fixture(arabic);
            let bytes = render_pdf(&doc, &template)
                .unwrap_or_else(|e| panic!("{} ({}): {e}", template.id, doc.language));
            assert!(bytes.starts_with(b"%PDF-") && bytes.len() > 1024);
            let pages = career_pdf::render_svg_pages(&doc, &template).unwrap();
            assert!(!pages.is_empty());
        }
    }
}

#[test]
fn invalid_user_template_is_a_clear_error() {
    let broken = Template::parse("user:broken", "broken", "#let x = (".into(), false);
    let err = render_pdf(&fixture(false), &broken).unwrap_err();
    assert!(matches!(&err, RenderError::Compilation { template, .. } if template == "broken"));
    assert!(err.to_string().contains("broken"));
    // A user template can't read files outside data.json.
    let snoop = Template::parse(
        "user:snoop",
        "snoop",
        "#read(\"/etc/passwd\")".into(),
        false,
    );
    assert!(matches!(
        render_pdf(&fixture(false), &snoop),
        Err(RenderError::Compilation { .. })
    ));
}

#[test]
fn template_language_mismatch_is_rejected() {
    let en_only = Template::parse(
        "user:en",
        "EN only",
        "// @languages: en\n#let d = json(\"data.json\")\n#d.name".into(),
        false,
    );
    assert_pdf_with(&fixture(false), &en_only);
    assert!(matches!(
        render_pdf(&fixture(true), &en_only),
        Err(RenderError::TemplateLanguage { language, .. }) if language == "ar"
    ));
}

fn assert_pdf_with(doc: &CvDocument, template: &Template) {
    assert!(render_pdf(doc, template).unwrap().starts_with(b"%PDF-"));
}

#[test]
fn renders_preserved_diacritics() {
    let mut doc = fixture(true);
    doc.preserve_diacritics = true;
    doc.name = "مُدِيرٌ مُدَّ هٰذا".into();
    assert_pdf(&doc);
}

#[test]
fn treats_typst_markup_as_literal_in_every_field() {
    // panic and invalid syntax would fail compilation if any field were evaluated.
    let payload = "#panic(\"x\") $x$ ] #read(\"/secret\") #include \"evil.typ\"";
    for arabic in [true, false] {
        let mut doc = fixture(arabic);
        doc.name = payload.into();
        doc.headline = payload.into();
        doc.contact = vec![payload.into()];
        doc.summary = Some(payload.into());
        for section in &mut doc.sections {
            section.title = payload.into();
            for entry in &mut section.entries {
                entry.title = payload.into();
                entry.subtitle = payload.into();
                entry.dates = payload.into();
                entry.bullets = vec![payload.into()];
            }
        }
        assert_pdf(&doc);
    }
}

#[test]
fn renders_empty_optional_content() {
    let mut doc = fixture(false);
    doc.summary = None;
    doc.contact.clear();
    doc.sections.clear();
    assert_pdf(&doc);
}

#[test]
fn rejects_unsupported_language() {
    let mut doc = fixture(false);
    doc.language = "fr".into();
    assert!(
        matches!(render_pdf(&doc, &ats()), Err(RenderError::UnsupportedLanguage(lang)) if lang == "fr")
    );
}

#[test]
fn svg_preview_pages_follow_layout() {
    let mut doc = fixture(true);
    let small = career_pdf::render_svg_pages(&doc, &ats()).unwrap();
    assert_eq!(small.len(), 1);
    assert!(small[0].starts_with("<svg"));
    doc.layout.font_size_pt = 12.0;
    doc.layout.paper = "us-letter".into();
    let big = career_pdf::render_svg_pages(&doc, &ats()).unwrap();
    assert_ne!(small[0], big[0]);
}
