//! Offline CV rendering with Typst templates and embedded fonts.
mod templates;
mod world;

pub use templates::{
    all_templates, builtin_templates, find_template, load_user_templates, Template,
    TemplateProblem, DEFAULT_TEMPLATE_ID,
};

use serde::{Deserialize, Serialize};
use typst_layout::PagedDocument;

/// A CV, independent of the application's domain model.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CvDocument {
    /// Supported values are `ar` and `en`.
    pub language: String,
    /// Retain Arabic marks at the cost of less reliable PDF text extraction.
    #[serde(default)]
    pub preserve_diacritics: bool,
    pub name: String,
    pub headline: String,
    pub contact: Vec<String>,
    pub summary: Option<String>,
    pub sections: Vec<CvSection>,
    /// Page layout knobs; missing fields use defaults, out-of-range values are clamped.
    #[serde(default)]
    pub layout: CvLayout,
}

/// User-adjustable page layout (see app/src/api.ts CvLayout).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CvLayout {
    pub font_size_pt: f64,
    pub line_height: f64,
    pub margin_mm: f64,
    pub section_gap_pt: f64,
    pub entry_gap_pt: f64,
    /// "start" or "center".
    pub header_align: String,
    /// "a4" or "us-letter".
    pub paper: String,
}

impl Default for CvLayout {
    fn default() -> Self {
        Self {
            font_size_pt: 10.5,
            line_height: 1.35,
            margin_mm: 18.0,
            section_gap_pt: 12.0,
            entry_gap_pt: 7.0,
            header_align: "start".into(),
            paper: "a4".into(),
        }
    }
}

impl CvLayout {
    /// Lenient parse of a stored layout object: unknown keys ignored, bad values defaulted.
    pub fn from_json(value: &serde_json::Value) -> Self {
        let d = Self::default();
        let num = |k: &str, dv: f64| {
            value
                .get(k)
                .and_then(serde_json::Value::as_f64)
                .unwrap_or(dv)
        };
        let text = |k: &str, dv: &str| {
            value
                .get(k)
                .and_then(serde_json::Value::as_str)
                .unwrap_or(dv)
                .to_owned()
        };
        Self {
            font_size_pt: num("font_size_pt", d.font_size_pt),
            line_height: num("line_height", d.line_height),
            margin_mm: num("margin_mm", d.margin_mm),
            section_gap_pt: num("section_gap_pt", d.section_gap_pt),
            entry_gap_pt: num("entry_gap_pt", d.entry_gap_pt),
            header_align: text("header_align", &d.header_align),
            paper: text("paper", &d.paper),
        }
        .clamped()
    }

    /// Keep every knob inside the range the UI offers (same limits as CV_LAYOUT_LIMITS).
    pub fn clamped(&self) -> Self {
        let c =
            |v: f64, lo: f64, hi: f64, dv: f64| if v.is_finite() { v.clamp(lo, hi) } else { dv };
        let d = Self::default();
        Self {
            font_size_pt: c(self.font_size_pt, 9.0, 12.0, d.font_size_pt),
            line_height: c(self.line_height, 1.1, 1.6, d.line_height),
            margin_mm: c(self.margin_mm, 10.0, 25.0, d.margin_mm),
            section_gap_pt: c(self.section_gap_pt, 6.0, 24.0, d.section_gap_pt),
            entry_gap_pt: c(self.entry_gap_pt, 2.0, 14.0, d.entry_gap_pt),
            header_align: if self.header_align == "center" {
                "center"
            } else {
                "start"
            }
            .into(),
            paper: if self.paper == "us-letter" {
                "us-letter"
            } else {
                "a4"
            }
            .into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CvSection {
    /// Fact type (positions, skills, languages, …); drives compact layouts. May be empty.
    #[serde(default)]
    pub kind: String,
    pub title: String,
    pub entries: Vec<CvEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CvEntry {
    pub title: String,
    pub subtitle: String,
    pub dates: String,
    pub bullets: Vec<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum RenderError {
    #[error("unsupported CV language {0:?}; expected ar or en")]
    UnsupportedLanguage(String),
    #[error("could not serialize CV: {0}")]
    Serialization(#[from] serde_json::Error),
    #[error("an embedded font could not be loaded")]
    InvalidFont,
    #[error("template {template:?} does not support language {language:?}")]
    TemplateLanguage { template: String, language: String },
    #[error("template {template:?} failed to compile: {message}")]
    Compilation { template: String, message: String },
    #[error("PDF export failed: {0}")]
    Export(String),
}

/// Remove U+064B..=U+0652 (including shadda) and U+0670.
/// The input and all other Unicode characters remain unchanged.
pub fn strip_harakat(s: &str) -> String {
    s.chars()
        .filter(|c| !matches!(c, '\u{064b}'..='\u{0652}' | '\u{0670}'))
        .collect()
}

// Normalize every JSON string, including fields added to the model in future.
fn normalize(value: &mut serde_json::Value, preserve: bool) {
    match value {
        serde_json::Value::String(s) => {
            if !preserve {
                *s = strip_harakat(s);
            }
            *s = s
                .chars()
                .map(|c| match c {
                    '\u{0660}'..='\u{0669}' => char::from(b'0' + (c as u32 - 0x0660) as u8),
                    '\u{06f0}'..='\u{06f9}' => char::from(b'0' + (c as u32 - 0x06f0) as u8),
                    _ => c,
                })
                .collect();
        }
        serde_json::Value::Array(items) => items.iter_mut().for_each(|v| normalize(v, preserve)),
        serde_json::Value::Object(fields) => {
            fields.values_mut().for_each(|v| normalize(v, preserve))
        }
        _ => {}
    }
}

/// Render a CV without filesystem access, system fonts, or network access.
/// User strings are JSON data, never evaluated as Typst source.
/// Arabic and Persian digits are normalized to Western digits. Harakat are
/// removed from data and template literals unless `preserve_diacritics` is set.
/// The caller's document is never modified. Languages other than `ar` and `en`
/// return [`RenderError::UnsupportedLanguage`].
pub fn render_pdf(doc: &CvDocument, template: &Template) -> Result<Vec<u8>, RenderError> {
    let document = compile(doc, template)?;
    typst_pdf::pdf(&document, &typst_pdf::PdfOptions::default())
        .map_err(|errors| RenderError::Export(format!("{errors:?}")))
}

/// Same layout as [`render_pdf`], one standalone SVG document per page (for live preview).
pub fn render_svg_pages(doc: &CvDocument, template: &Template) -> Result<Vec<String>, RenderError> {
    let document = compile(doc, template)?;
    let options = typst_svg::SvgOptions::default();
    Ok(document
        .pages()
        .iter()
        .map(|page| typst_svg::svg(page, &options))
        .collect())
}

fn compile(doc: &CvDocument, template: &Template) -> Result<PagedDocument, RenderError> {
    if !matches!(doc.language.as_str(), "ar" | "en") {
        return Err(RenderError::UnsupportedLanguage(doc.language.clone()));
    }
    if !template.supports(&doc.language) {
        return Err(RenderError::TemplateLanguage {
            template: template.name.clone(),
            language: doc.language.clone(),
        });
    }
    let mut doc = doc.clone();
    doc.layout = doc.layout.clamped();
    let mut data = serde_json::to_value(&doc)?;
    normalize(&mut data, doc.preserve_diacritics);
    let source = if doc.preserve_diacritics {
        template.source.clone()
    } else {
        strip_harakat(&template.source)
    };
    let world = world::CvWorld::new(source, serde_json::to_vec(&data)?)?;
    let document = typst::compile::<PagedDocument>(&world)
        .output
        .map_err(|errors| RenderError::Compilation {
            template: template.name.clone(),
            message: errors
                .iter()
                .map(|e| e.message.to_string())
                .collect::<Vec<_>>()
                .join("\n"),
        })?;
    Ok(document)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn layout_parse_is_lenient_and_clamped() {
        let l = CvLayout::from_json(&serde_json::json!({
            "font_size_pt": 40, "line_height": "x", "margin_mm": 5,
            "header_align": "center", "paper": "tabloid", "extra": 1
        }));
        assert_eq!(l.font_size_pt, 12.0);
        assert_eq!(l.line_height, 1.35);
        assert_eq!(l.margin_mm, 10.0);
        assert_eq!(l.header_align, "center");
        assert_eq!(l.paper, "a4");
        assert_eq!(
            CvLayout::from_json(&serde_json::json!({})),
            CvLayout::default()
        );
    }

    #[test]
    fn removes_all_target_marks() {
        assert_eq!(strip_harakat("مُدِيرٌ"), "مدير");
        assert_eq!(strip_harakat("طوّر مُدَّ"), "طور مد");
        assert_eq!(
            strip_harakat(
                "\u{064b}\u{064c}\u{064d}\u{064e}\u{064f}\u{0650}\u{0651}\u{0652}\u{0670}"
            ),
            ""
        );
    }

    #[test]
    fn leaves_other_text_unchanged() {
        let text = "مدير English 123 #panic(\"x\") $x$ ] آ \u{0653}";
        assert_eq!(strip_harakat(text), text);
    }

    #[test]
    fn normalization_covers_nested_fields_and_preserve_toggle() {
        let original = serde_json::json!({"name": "مُدِيرٌ ١۲", "sections": [{"title": "طوّر", "bullets": ["هٰذا"]}]});
        let mut stripped = original.clone();
        normalize(&mut stripped, false);
        assert_eq!(
            stripped,
            serde_json::json!({"name": "مدير 12", "sections": [{"title": "طور", "bullets": ["هذا"]}]})
        );
        let mut preserved = original.clone();
        normalize(&mut preserved, true);
        assert_eq!(preserved["name"], "مُدِيرٌ 12");
        assert_eq!(preserved["sections"], original["sections"]);
    }
}
