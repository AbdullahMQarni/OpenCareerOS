mod world;
use std::{env, error::Error, fs, path::Path, time::Instant};
use typst::{foundations::Bytes, WorldExt};
use typst_layout::PagedDocument;
use world::CvWorld;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn compile(world: &CvWorld) -> Result<PagedDocument> {
    let result = typst::compile::<PagedDocument>(world);
    for warning in result.warnings { eprintln!("warning: {}", warning.message); }
    result.output.map_err(|errors| {
        errors.iter().map(|e| format!("{} at {:?}", e.message, world.range(e.span))).collect::<Vec<_>>().join("\n").into()
    })
}

fn parent(path: &Path) -> Result<()> {
    if let Some(p) = path.parent().filter(|p| !p.as_os_str().is_empty()) { fs::create_dir_all(p)?; }
    Ok(())
}

fn run() -> Result<()> {
    let args: Vec<_> = env::args().skip(1).collect();
    if !(args.len() == 2 || (args.len() == 4 && args[2] == "--png")) {
        return Err("Usage: typst-pdf-spike <fixture.json> <out.pdf> [--png out.png]".into());
    }
    let setup = Instant::now();
    let mut data: serde_json::Value = serde_json::from_slice(&fs::read(&args[0])?)?;
    if let Ok(font) = env::var("SPIKE_AR_FONT") { data["ar_font"] = font.into(); }
    if let Ok(lang) = env::var("SPIKE_AR_LANG") { data["ar_lang"] = lang.into(); }
    if env::var("SPIKE_LIGATURES").as_deref() == Ok("false") { data["ligatures"] = false.into(); }
    let mut world = CvWorld::new(Path::new(env!("CARGO_MANIFEST_DIR")), serde_json::to_vec(&data)?)?;
    println!("world_setup_ms={:.3}", setup.elapsed().as_secs_f64() * 1000.0);
    let start = Instant::now();
    let document = compile(&world)?;
    let cold = start.elapsed().as_secs_f64() * 1000.0;
    let export = Instant::now();
    let pdf = typst_pdf::pdf(&document, &typst_pdf::PdfOptions::default()).map_err(|e| format!("PDF export: {e:?}"))?;
    let pdf_ms = export.elapsed().as_secs_f64() * 1000.0;
    parent(Path::new(&args[1]))?;
    fs::write(&args[1], pdf)?;
    let mut png_ms = 0.0;
    if args.len() == 4 {
        let render = Instant::now();
        let pixmap = typst_render::render(&document.pages()[0], &typst_render::RenderOptions::default());
        let bytes = pixmap.encode_png()?;
        png_ms = render.elapsed().as_secs_f64() * 1000.0;
        parent(Path::new(&args[3]))?;
        fs::write(&args[3], bytes)?;
    }
    println!("pages={} cold_compile_ms={cold:.3} pdf_export_ms={pdf_ms:.3} png_render_encode_ms={png_ms:.3}", document.pages().len());
    let mut warm = Vec::new();
    let mut preview = Vec::new();
    let original = data["summary"].as_str().ok_or("Fixture summary must be a string")?.to_owned();
    for i in 1..=5 {
        // A visible body edit invalidates evaluation/layout; never benchmark identical input.
        data["summary"] = format!("{original} ({i})").into();
        world.data = Bytes::new(serde_json::to_vec(&data)?);
        let start = Instant::now();
        let document = compile(&world)?;
        let ms = start.elapsed().as_secs_f64() * 1000.0;
        let _pdf = typst_pdf::pdf(&document, &typst_pdf::PdfOptions::default()).map_err(|e| format!("PDF export: {e:?}"))?;
        if args.len() == 4 {
            let _png = typst_render::render(&document.pages()[0], &typst_render::RenderOptions::default()).encode_png()?;
        }
        let total = start.elapsed().as_secs_f64() * 1000.0;
        println!("warm_{i}_compile_ms={ms:.3} compile_export_preview_ms={total:.3}");
        warm.push(ms); preview.push(total);
        comemo::evict(10);
    }
    println!("warm_min_ms={:.3} warm_avg_ms={:.3} warm_pipeline_min_ms={:.3} warm_pipeline_avg_ms={:.3}",
        warm.iter().copied().fold(f64::INFINITY, f64::min), warm.iter().sum::<f64>() / 5.0,
        preview.iter().copied().fold(f64::INFINITY, f64::min), preview.iter().sum::<f64>() / 5.0);
    Ok(())
}

fn main() {
    if let Err(error) = run() { eprintln!("{error}"); std::process::exit(1); }
}