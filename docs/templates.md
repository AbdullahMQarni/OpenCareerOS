# CV templates

OpenCareerOS renders CVs with [Typst](https://typst.app/docs/). A template is one
`.typ` file. Two ship with the app:

| id       | Name   | Look |
|----------|--------|------|
| `ats`    | ATS    | Single column, plain. Safest for applicant tracking systems. Default. |
| `modern` | Modern | Dark header band, saffron accents, skill chips. Still single column and text-extractable. |

Sources: [`crates/career-pdf/templates/`](../crates/career-pdf/templates/).

## Adding your own template

1. Put a `.typ` file in the app's templates folder. The CV screen shows its exact
   path under the template picker. By platform:
   - Windows: `%APPDATA%\io.github.opencareeros.app\templates\`
   - macOS: `~/Library/Application Support/io.github.opencareeros.app/templates/`
   - Linux: `~/.local/share/io.github.opencareeros.app/templates/`
2. Open a CV. The folder is scanned each time a CV opens, so you don't need to
   restart. Your template shows up in the picker as `<name> — your template`.
   Its id is `user:<file name without .typ>`.

The quickest start is to copy `cv.typ` or `modern.typ` and edit it.

### Metadata

Put `// @key: value` comment lines at the top of the file. Scanning stops at the
first line that is not a comment or blank.

```typst
// @name: Two Column
// @description: Sidebar with contact and skills.
// @languages: en
```

| Key            | Default              | Meaning |
|----------------|----------------------|---------|
| `@name`        | file name            | Shown in the picker. |
| `@description` | empty                | Shown under the picker. |
| `@languages`   | `ar, en`             | CV languages the template supports. The picker disables the template for any other CV language, and rendering refuses it. |

The AI features planned for later pick templates by `@name` and
`@description`, so write the description as a plain sentence.

## Data contract

The template reads one file, `data.json`:

```typst
#let d = json("data.json")
```

Its shape (Rust: `career_pdf::CvDocument`):

```jsonc
{
  "language": "ar",              // "ar" | "en": set text direction from this
  "preserve_diacritics": false,
  "name": "سارة المنصور",
  "headline": "أخصائية عمليات رقمية",   // may be ""
  "contact": ["sara@example.com", "+966 500 000 000"],
  "summary": "…",                // string, or null when empty
  "sections": [
    {
      "kind": "positions",       // positions | education | skills | languages |
                                 // projects | certificates | achievements | ""
      "title": "الخبرة المهنية",  // already translated
      "entries": [
        {
          "title": "…",
          "subtitle": "…",       // for skills: the category; for languages: the level
          "dates": "2021–2024",  // may be ""
          "bullets": ["…"]
        }
      ]
    }
  ],
  "layout": {                    // the user's sliders, already clamped to these ranges
    "font_size_pt": 10.5,        // 9–12
    "line_height": 1.35,         // 1.1–1.6
    "margin_mm": 18,             // 10–25
    "section_gap_pt": 12,        // 6–24
    "entry_gap_pt": 7,           // 2–14
    "header_align": "start",     // "start" | "center"
    "paper": "a4"                // "a4" | "us-letter"
  }
}
```

Before your template sees the data:

- Arabic-Indic and Persian digits become Western digits.
- Harakat are removed from the data and from your template's own text, unless
  `preserve_diacritics` is true. Removing them keeps PDF text extraction reliable.

Honour `layout` so the app's sliders affect your template. Ignoring a value is
allowed but confuses users.

## Rules

- **Sandboxed.** A template can read `data.json` and nothing else. `read()`,
  `image()`, `#include` and `#import` of other files all fail. You can't use
  packages (`@preview/...`) or network access.
- **Fonts.** Only the bundled fonts exist: `IBM Plex Sans` and
  `IBM Plex Sans Arabic`, in Regular and Bold. Use `fallback: false` and check
  that every glyph you use (bullets, icons) is in those fonts. A missing glyph
  renders as an empty box.
- **Data is data.** Every string arrives as a Typst string. User text is never
  evaluated as markup.
- **Errors.** A template that fails to compile shows Typst's error message in the
  preview panel. The app doesn't crash. Fix the file and reopen the CV.

## Test a template from the command line

```sh
cargo run -p career-pdf --example render -- \
  crates/career-pdf/tests/fixtures/ar.json out.pdf path/to/mine.typ
```

This writes `out.pdf` and one `out-pageN.svg` per page. Run it with both
`ar.json` and `en.json`. You can also pass a built-in id (`ats`, `modern`)
instead of a file.
