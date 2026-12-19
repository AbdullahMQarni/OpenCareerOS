//! Bundled playbooks and validated, explicitly approved local skills.
use crate::{Error, Result, Risk, ToolRegistry};
use serde::Serialize;
use std::{fs, io::Write, path::Path, sync::LazyLock};
#[derive(Clone, Debug, Serialize)]
pub struct Playbook {
    pub name: String,
    pub description: String,
    pub tools: Vec<String>,
    pub version: u32,
    pub body: String,
    pub source: String,
}
#[derive(Debug, Serialize)]
pub struct SkillProblem {
    pub file: String,
    pub error: String,
}
#[derive(Debug, Serialize)]
pub struct PlaybooksList {
    pub playbooks: Vec<Playbook>,
    pub problems: Vec<SkillProblem>,
    pub folder: String,
}
pub static PLAYBOOKS: LazyLock<Vec<Playbook>> = LazyLock::new(|| {
    [
        include_str!("../playbooks/apply.md"),
        include_str!("../playbooks/follow-through.md"),
        include_str!("../playbooks/prepare.md"),
        include_str!("../playbooks/capture.md"),
    ]
    .iter()
    .map(|s| parse_skill(s, "bundled").expect("valid bundled playbook"))
    .collect()
});
fn invalid(message: &str) -> Error {
    career_core::Error::InvalidInput(message.into()).into()
}
pub fn valid_skill_name(name: &str) -> bool {
    career_core::archive::valid_skill_filename(&format!("{name}.md"))
        && name
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-' || c == b'_')
}
pub fn parse_skill(source: &str, origin: &str) -> Result<Playbook> {
    if source.len() > 32_000 {
        return Err(invalid("Skill exceeds 32,000 bytes"));
    }
    let source = source.replace("\r\n", "\n");
    let (header, body) = source
        .strip_prefix("---\n")
        .and_then(|s| s.split_once("\n---\n"))
        .ok_or_else(|| invalid("Missing skill front matter"))?;
    let mut fields = std::collections::HashMap::new();
    for line in header.lines() {
        let (k, v) = line
            .split_once(':')
            .ok_or_else(|| invalid("Invalid front matter"))?;
        if !["name", "description", "tools", "version"].contains(&k.trim())
            || fields.insert(k.trim(), v.trim()).is_some()
        {
            return Err(invalid("Unknown or duplicate front matter field"));
        }
    }
    let get = |k| {
        fields
            .get(k)
            .copied()
            .ok_or_else(|| invalid("Missing front matter field"))
    };
    let name = get("name")?.to_owned();
    let description = get("description")?.to_owned();
    let version = get("version")?
        .parse::<u32>()
        .map_err(|_| invalid("Invalid skill version"))?;
    let list = get("tools")?;
    let list = list
        .strip_prefix('[')
        .and_then(|s| s.strip_suffix(']'))
        .ok_or_else(|| invalid("tools must be an inline list"))?;
    let tools: Vec<String> = if list.trim().is_empty() {
        vec![]
    } else {
        list.split(',')
            .map(|s| s.trim().trim_matches('"').trim_matches('\'').to_owned())
            .collect()
    };
    let skill = Playbook {
        name,
        description,
        tools,
        version,
        body: body.trim().into(),
        source: origin.into(),
    };
    validate_skill(&skill)?;
    Ok(skill)
}
fn validate_skill(skill: &Playbook) -> Result<()> {
    if !valid_skill_name(&skill.name)
        || skill.description.trim().is_empty()
        || skill.description.chars().count() > 500
        || skill.description.contains(['\n', '\r'])
        || skill.body.trim().is_empty()
        || skill.body.len() > 28_000
        || skill.version == 0
    {
        return Err(invalid("Invalid skill name, description, body or version"));
    }
    let registry = ToolRegistry::builtin();
    let mut seen = std::collections::HashSet::new();
    for name in &skill.tools {
        if registry
            .get(name)
            .is_none_or(|t| t.risk == Risk::Destructive)
            || !seen.insert(name)
        {
            return Err(invalid(
                "Skill tools must be unique registered non-destructive tools",
            ));
        }
    }
    Ok(())
}
fn safe_path(path: &Path) -> Result<()> {
    match fs::symlink_metadata(path) {
        Ok(m) if m.file_type().is_symlink() => Err(invalid("Skill paths cannot be links")),
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(career_core::Error::from(e).into())
        }
        _ => Ok(()),
    }
}
pub fn playbooks_list(folder: &Path) -> PlaybooksList {
    let mut result = PlaybooksList {
        playbooks: PLAYBOOKS.clone(),
        problems: vec![],
        folder: folder.to_string_lossy().into_owned(),
    };
    for (dir, source) in [
        (folder.to_path_buf(), "user"),
        (folder.join("proposed"), "proposed"),
    ] {
        let mut scan = || -> Result<Vec<Playbook>> {
            safe_path(folder)?;
            safe_path(&dir)?;
            let entries = match fs::read_dir(&dir) {
                Ok(e) => e,
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
                Err(e) => return Err(career_core::Error::from(e).into()),
            };
            let mut books = vec![];
            for entry in entries {
                let entry = entry.map_err(career_core::Error::from)?;
                let path = entry.path();
                if path.extension().is_none_or(|s| s != "md") {
                    continue;
                }
                let parsed = || -> Result<Playbook> {
                    safe_path(&path)?;
                    if entry.metadata().map_err(career_core::Error::from)?.len() > 32_000 {
                        return Err(invalid("Skill file too large"));
                    }
                    let book = parse_skill(
                        &fs::read_to_string(&path).map_err(career_core::Error::from)?,
                        source,
                    )?;
                    if path.file_stem().and_then(|s| s.to_str()) != Some(book.name.as_str()) {
                        return Err(invalid("Skill name must match filename"));
                    }
                    Ok(book)
                };
                match parsed() {
                    Ok(b) => books.push(b),
                    Err(e) => result.problems.push(SkillProblem {
                        file: path.to_string_lossy().into_owned(),
                        error: match e {
                            Error::Core(e) => e.to_string(),
                            other => other.to_string(),
                        },
                    }),
                }
            }
            books.sort_by(|a, b| a.name.cmp(&b.name));
            Ok(books)
        };
        match scan() {
            Ok(books) => result.playbooks.extend(books),
            Err(e) => result.problems.push(SkillProblem {
                file: dir.to_string_lossy().into_owned(),
                error: e.to_string(),
            }),
        }
    }
    result
}
pub fn playbook(name: &str) -> Option<Playbook> {
    PLAYBOOKS.iter().find(|p| p.name == name).cloned()
}
pub fn find_playbook(folder: Option<&Path>, name: &str) -> Option<Playbook> {
    folder
        .and_then(|dir| {
            playbooks_list(dir)
                .playbooks
                .into_iter()
                .find(|p| p.source == "user" && p.name == name)
        })
        .or_else(|| playbook(name))
}
pub fn propose_skill(folder: &Path, args: &serde_json::Value) -> Result<()> {
    let skill = Playbook {
        name: crate::text(args, "name").into(),
        description: crate::text(args, "description").into(),
        tools: serde_json::from_value(args["tools"].clone())?,
        body: crate::text(args, "body").into(),
        version: find_playbook(Some(folder), crate::text(args, "name"))
            .map_or(1, |p| p.version.saturating_add(1)),
        source: "proposed".into(),
    };
    validate_skill(&skill)?;
    let proposed = folder.join("proposed");
    safe_path(folder)?;
    safe_path(&proposed)?;
    fs::create_dir_all(&proposed).map_err(career_core::Error::from)?;
    let path = proposed.join(format!("{}.md", skill.name));
    safe_path(&path)?;
    let content = format!(
        "---\nname: {}\ndescription: {}\ntools: {}\nversion: {}\n---\n{}\n",
        skill.name,
        skill.description,
        serde_json::to_string(&skill.tools)?,
        skill.version,
        skill.body
    );
    parse_skill(&content, "proposed")?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
        .map_err(career_core::Error::from)?;
    if let Err(error) = file
        .write_all(content.as_bytes())
        .and_then(|_| file.sync_all())
    {
        drop(file);
        let _ = fs::remove_file(&path);
        return Err(career_core::Error::from(error).into());
    }
    Ok(())
}
pub fn skill_decide(folder: &Path, name: &str, approve: bool) -> Result<()> {
    if !valid_skill_name(name) {
        return Err(invalid("Invalid skill name"));
    }
    let proposed = folder.join("proposed");
    let from = proposed.join(format!("{name}.md"));
    for p in [folder, &proposed, &from] {
        safe_path(p)?;
    }
    if approve {
        if fs::metadata(&from).map_err(career_core::Error::from)?.len() > 32_000 {
            return Err(invalid("Skill file too large"));
        }
        let book = parse_skill(
            &fs::read_to_string(&from).map_err(career_core::Error::from)?,
            "proposed",
        )?;
        if book.name != name {
            return Err(invalid("Skill name must match filename"));
        }
    }
    let archive = folder.join("archived");
    safe_path(&archive)?;
    fs::create_dir_all(&archive).map_err(career_core::Error::from)?;
    let target = folder.join(format!("{name}.md"));
    safe_path(&target)?;
    let archived = archive.join(format!(
        "{}-{}.md",
        name.chars().take(55).collect::<String>(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    ));
    if approve {
        if target.exists() {
            fs::rename(&target, &archived).map_err(career_core::Error::from)?;
        }
        if let Err(error) = fs::rename(from, &target) {
            if archived.exists() {
                let _ = fs::rename(&archived, &target);
            }
            return Err(career_core::Error::from(error).into());
        }
    } else {
        fs::rename(from, archived).map_err(career_core::Error::from)?;
    }
    Ok(())
}
