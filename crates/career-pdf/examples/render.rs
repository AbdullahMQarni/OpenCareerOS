use std::{env, error::Error, fs, path::Path};

use career_pdf::{find_template, render_pdf, render_svg_pages, CvDocument, Template};

/// `render <fixture.json> <out.pdf> [template-id | path/to/template.typ]` writes the
/// PDF and `<out>-pageN.svg` previews. Default template: `ats`.
fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args().skip(1).collect();
    if !(2..=3).contains(&args.len()) {
        return Err("usage: render <fixture.json> <out.pdf> [template-id | file.typ]".into());
    }
    let doc: CvDocument = serde_json::from_slice(&fs::read(&args[0])?)?;
    let choice = args.get(2).map_or("", String::as_str);
    let template = if choice.ends_with(".typ") {
        let path = Path::new(choice);
        let stem = path.file_stem().unwrap_or_default().to_string_lossy();
        Template::parse(
            &format!("user:{stem}"),
            &stem,
            fs::read_to_string(path)?,
            false,
        )
    } else {
        find_template(None, choice).ok_or_else(|| format!("unknown template {choice:?}"))?
    };
    let pdf = render_pdf(&doc, &template)?;
    fs::write(&args[1], &pdf)?;
    let stem = args[1].trim_end_matches(".pdf");
    for (i, svg) in render_svg_pages(&doc, &template)?.iter().enumerate() {
        fs::write(format!("{stem}-page{}.svg", i + 1), svg)?;
    }
    println!("Rendered {} bytes with {:?}", pdf.len(), template.name);
    Ok(())
}
