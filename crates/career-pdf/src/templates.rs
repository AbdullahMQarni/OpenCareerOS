//! CV templates: built-ins compiled into the binary, plus user `.typ` files
//! discovered in a folder. Metadata lives in `// @key: value` header comments
//! (see docs/templates.md).
use std::path::Path;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Template {
    /// Built-ins: `ats`, `modern`. User files: `user:<file stem>`.
    pub id: String,
    pub name: String,
    pub description: String,
    /// Languages the template declares support for (`ar`, `en`).
    pub languages: Vec<String>,
    pub builtin: bool,
    #[serde(skip)]
    pub source: String,
}

/// A user template file that could not be loaded.
#[derive(Debug, Clone, Serialize)]
pub struct TemplateProblem {
    pub file: String,
    pub error: String,
}

pub const DEFAULT_TEMPLATE_ID: &str = "ats";

impl Template {
    /// Parse metadata from the leading `// @key: value` comment lines.
    /// Missing `@name` falls back to `fallback_name`; missing `@languages` means `ar, en`.
    pub fn parse(id: &str, fallback_name: &str, source: String, builtin: bool) -> Self {
        let mut name = fallback_name.to_owned();
        let mut description = String::new();
        let mut languages = vec!["ar".to_owned(), "en".to_owned()];
        for line in source.lines().map(str::trim) {
            let Some(rest) = line.strip_prefix("//") else {
                if line.is_empty() {
                    continue;
                }
                break; // metadata only in the leading comment block
            };
            let Some((key, value)) = rest
                .trim()
                .strip_prefix('@')
                .and_then(|r| r.split_once(':'))
            else {
                continue;
            };
            let value = value.trim();
            match key.trim() {
                "name" if !value.is_empty() => name = value.to_owned(),
                "description" => description = value.to_owned(),
                "languages" => {
                    languages = value
                        .split(',')
                        .map(|l| l.trim().to_lowercase())
                        .filter(|l| !l.is_empty())
                        .collect()
                }
                _ => {}
            }
        }
        Self {
            id: id.to_owned(),
            name,
            description,
            languages,
            builtin,
            source,
        }
    }

    pub fn supports(&self, language: &str) -> bool {
        self.languages.iter().any(|l| l == language)
    }
}

pub fn builtin_templates() -> Vec<Template> {
    vec![
        Template::parse(
            "ats",
            "ATS",
            include_str!("../templates/cv.typ").into(),
            true,
        ),
        Template::parse(
            "modern",
            "Modern",
            include_str!("../templates/modern.typ").into(),
            true,
        ),
    ]
}

/// Read every `*.typ` file directly inside `dir`, sorted by file name.
/// A missing folder yields no templates and no problems.
pub fn load_user_templates(dir: &Path) -> (Vec<Template>, Vec<TemplateProblem>) {
    let mut templates = Vec::new();
    let mut problems = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return (templates, problems);
    };
    let mut paths: Vec<_> = entries
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.is_file() && p.extension().is_some_and(|x| x == "typ"))
        .collect();
    paths.sort();
    for path in paths {
        let file = path
            .file_name()
            .map(|f| f.to_string_lossy().into_owned())
            .unwrap_or_default();
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        match std::fs::read_to_string(&path) {
            Ok(source) => templates.push(Template::parse(
                &format!("user:{stem}"),
                &stem,
                source,
                false,
            )),
            Err(e) => problems.push(TemplateProblem {
                file,
                error: e.to_string(),
            }),
        }
    }
    (templates, problems)
}

/// Built-ins first, then user templates from `dir` (if given).
pub fn all_templates(dir: Option<&Path>) -> (Vec<Template>, Vec<TemplateProblem>) {
    let mut templates = builtin_templates();
    let (user, problems) = dir.map(load_user_templates).unwrap_or_default();
    templates.extend(user);
    (templates, problems)
}

/// Find a template by id; empty or legacy `default` ids mean the default template.
pub fn find_template(dir: Option<&Path>, id: &str) -> Option<Template> {
    let id = match id {
        "" | "default" => DEFAULT_TEMPLATE_ID,
        other => other,
    };
    if id.starts_with("user:") {
        dir.and_then(|d| load_user_templates(d).0.into_iter().find(|t| t.id == id))
    } else {
        builtin_templates().into_iter().find(|t| t.id == id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_header_metadata_and_stops_at_code() {
        let src = "// @name: Clean\n// @description: Two columns\n// @languages: EN\n\n#let x = 1\n// @name: ignored";
        let t = Template::parse("user:clean", "clean", src.into(), false);
        assert_eq!(t.name, "Clean");
        assert_eq!(t.description, "Two columns");
        assert_eq!(t.languages, ["en"]);
        assert!(t.supports("en") && !t.supports("ar"));
    }

    #[test]
    fn missing_metadata_uses_defaults() {
        let t = Template::parse("user:x", "x", "#let d = 1".into(), false);
        assert_eq!(t.name, "x");
        assert_eq!(t.languages, ["ar", "en"]);
    }

    #[test]
    fn discovers_user_folder_and_resolves_ids() {
        let dir = std::env::temp_dir().join(format!("ocos-tpl-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("mine.typ"), "// @name: Mine\n").unwrap();
        std::fs::write(dir.join("notes.txt"), "skip").unwrap();
        let (all, problems) = all_templates(Some(&dir));
        assert!(problems.is_empty());
        let ids: Vec<_> = all.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["ats", "modern", "user:mine"]);
        assert_eq!(find_template(Some(&dir), "user:mine").unwrap().name, "Mine");
        assert_eq!(find_template(None, "").unwrap().id, "ats");
        assert_eq!(find_template(None, "default").unwrap().id, "ats");
        assert!(find_template(Some(&dir), "user:gone").is_none());
        assert!(load_user_templates(&dir.join("missing")).0.is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
