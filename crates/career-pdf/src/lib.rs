//! Offline CV rendering with an embedded Typst template and fonts.
mod world;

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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CvSection {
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
    #[error("Typst compilation failed: {0}")]
    Compilation(String),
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
pub fn render_pdf(doc: &CvDocument) -> Result<Vec<u8>, RenderError> {
    if !matches!(doc.language.as_str(), "ar" | "en") {
        return Err(RenderError::UnsupportedLanguage(doc.language.clone()));
    }
    let mut data = serde_json::to_value(doc)?;
    normalize(&mut data, doc.preserve_diacritics);
    let template = include_str!("../templates/cv.typ");
    let template = if doc.preserve_diacritics {
        template.to_owned()
    } else {
        strip_harakat(template)
    };
    let world = world::CvWorld::new(template, serde_json::to_vec(&data)?)?;
    let document = typst::compile::<PagedDocument>(&world)
        .output
        .map_err(|errors| {
            RenderError::Compilation(
                errors
                    .iter()
                    .map(|e| e.message.to_string())
                    .collect::<Vec<_>>()
                    .join("\n"),
            )
        })?;
    typst_pdf::pdf(&document, &typst_pdf::PdfOptions::default())
        .map_err(|errors| RenderError::Export(format!("{errors:?}")))
}

#[cfg(test)]
mod tests {
    use super::*;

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
