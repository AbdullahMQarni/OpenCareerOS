use std::{env, error::Error, fs};

use career_pdf::{render_pdf, render_svg_pages, CvDocument};

/// `render <fixture.json> <out.pdf>` writes the PDF and `<out>-pageN.svg` previews.
fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args().skip(1).collect();
    if args.len() != 2 {
        return Err("usage: render <fixture.json> <out.pdf>".into());
    }
    let doc: CvDocument = serde_json::from_slice(&fs::read(&args[0])?)?;
    let pdf = render_pdf(&doc)?;
    fs::write(&args[1], &pdf)?;
    let stem = args[1].trim_end_matches(".pdf");
    for (i, svg) in render_svg_pages(&doc)?.iter().enumerate() {
        fs::write(format!("{stem}-page{}.svg", i + 1), svg)?;
    }
    println!("Rendered {} bytes", pdf.len());
    Ok(())
}
