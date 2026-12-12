use std::{env, error::Error, fs};

use career_pdf::{render_pdf, CvDocument};

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    if args.len() != 2 {
        return Err("usage: render <fixture.json> <out.pdf>".into());
    }
    let doc: CvDocument = serde_json::from_slice(&fs::read(&args[0])?)?;
    let pdf = render_pdf(&doc)?;
    fs::write(&args[1], &pdf)?;
    println!("Rendered {} bytes", pdf.len());
    Ok(())
}
