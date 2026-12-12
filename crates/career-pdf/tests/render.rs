use career_pdf::{render_pdf, CvDocument, RenderError};

fn fixture(arabic: bool) -> CvDocument {
    serde_json::from_str(if arabic {
        include_str!("fixtures/ar.json")
    } else {
        include_str!("fixtures/en.json")
    })
    .unwrap()
}

fn assert_pdf(doc: &CvDocument) {
    let bytes = render_pdf(doc).expect("CV should render");
    assert!(bytes.starts_with(b"%PDF-"));
    assert!(bytes.len() > 1024, "PDF is only {} bytes", bytes.len());
}

#[test]
fn renders_arabic_fixture() {
    assert_pdf(&fixture(true));
}

#[test]
fn renders_english_fixture() {
    assert_pdf(&fixture(false));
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
        matches!(render_pdf(&doc), Err(RenderError::UnsupportedLanguage(lang)) if lang == "fr")
    );
}

#[test]
fn svg_preview_pages_follow_layout() {
    let mut doc = fixture(true);
    let small = career_pdf::render_svg_pages(&doc).unwrap();
    assert_eq!(small.len(), 1);
    assert!(small[0].starts_with("<svg"));
    doc.layout.font_size_pt = 12.0;
    doc.layout.paper = "us-letter".into();
    let big = career_pdf::render_svg_pages(&doc).unwrap();
    assert_ne!(small[0], big[0]);
}
