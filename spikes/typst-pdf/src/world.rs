use chrono::{DateTime, Datelike, Local, Utc};
use std::{fs, path::Path};
use typst::{Library, LibraryExt, World, diag::{FileError, FileResult}, foundations::{Bytes, Datetime, Duration}, syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot}, text::{Font, FontBook}, utils::LazyHash};

pub struct CvWorld {
    library: LazyHash<Library>,
    book: LazyHash<FontBook>,
    fonts: Vec<Font>,
    source: Source,
    data_id: FileId,
    pub data: Bytes,
    now: DateTime<Utc>,
}

impl CvWorld {
    pub fn new(root: &Path, data: Vec<u8>) -> Result<Self, Box<dyn std::error::Error>> {
        let mut paths = fs::read_dir(root.join("fonts"))?.map(|e| e.map(|e| e.path())).collect::<Result<Vec<_>, _>>()?;
        paths.sort();
        let mut fonts = Vec::new();
        for path in paths {
            if path.extension().is_some_and(|e| e == "ttf" || e == "otf") {
                let bytes = Bytes::new(fs::read(&path)?);
                let faces: Vec<_> = Font::iter(bytes).collect();
                if faces.is_empty() { return Err(format!("Invalid font: {}", path.display()).into()); }
                fonts.extend(faces);
            }
        }
        if fonts.is_empty() { return Err("No bundled fonts found".into()); }
        let book = LazyHash::new(FontBook::from_fonts(&fonts));
        let main_id = FileId::new(RootedPath::new(VirtualRoot::Project, VirtualPath::new("/cv.typ")?));
        Ok(Self {
            library: LazyHash::new(Library::default()), book, fonts,
            source: Source::new(main_id, fs::read_to_string(root.join("templates/cv.typ"))?),
            data_id: FileId::new(RootedPath::new(VirtualRoot::Project, VirtualPath::new("/data.json")?)),
            data: Bytes::new(data), now: Utc::now(),
        })
    }
}

impl World for CvWorld {
    fn library(&self) -> &LazyHash<Library> { &self.library }
    fn book(&self) -> &LazyHash<FontBook> { &self.book }
    fn main(&self) -> FileId { self.source.id() }
    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.main() { Ok(self.source.clone()) } else { Err(FileError::AccessDenied) }
    }
    fn file(&self, id: FileId) -> FileResult<Bytes> {
        if id == self.data_id { Ok(self.data.clone()) }
        else if id == self.main() { Ok(Bytes::from_string(self.source.text().to_owned())) }
        else { Err(FileError::AccessDenied) }
    }
    fn font(&self, index: usize) -> Option<Font> { self.fonts.get(index).cloned() }
    fn today(&self, offset: Option<Duration>) -> Option<Datetime> {
        let date = match offset {
            Some(offset) => (self.now + chrono::Duration::seconds(offset.seconds() as i64)).date_naive(),
            None => self.now.with_timezone(&Local).date_naive(),
        };
        Datetime::from_ymd(date.year(), date.month() as u8, date.day() as u8)
    }
}