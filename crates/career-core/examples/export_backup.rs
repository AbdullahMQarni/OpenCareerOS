//! `export_backup <db-file> <out.json>`: write an app-compatible JSON backup of a
//! database file. Point it at a COPY: opening runs pending migrations.
use std::{env, error::Error, fs, path::Path};

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = env::args().skip(1).collect();
    let [db_path, out] = args.as_slice() else {
        return Err("usage: export_backup <db-file> <out.json>".into());
    };
    let db = career_core::open(Path::new(db_path))?;
    let backup = db.export_json()?;
    for (table, rows) in backup["tables"].as_object().into_iter().flatten() {
        let n = rows.as_array().map_or(0, Vec::len);
        if n > 0 {
            println!("{table}: {n}");
        }
    }
    fs::write(out, serde_json::to_string_pretty(&backup)?)?;
    println!("wrote {out}");
    Ok(())
}
