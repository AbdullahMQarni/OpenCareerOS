# Typst bilingual CV spike (issue #3)

Standalone Rust CLI. No Tauri, frontend, database, system font discovery, or Typst package downloads. All template file access is restricted to `/cv.typ` and a virtual `/data.json`. Fonts are loaded exclusively from `fonts/`. Runtime is offline.

## Run

From this directory, with stable MSVC Rust and Visual Studio's C++ linker installed:

```powershell
cargo build --release
cargo run --release -- fixtures/cv-ar.json out/cv-ar.pdf --png out/cv-ar.png
cargo run --release -- fixtures/cv-en.json out/cv-en.pdf --png out/cv-en.png
node check-text.mjs out/cv-ar.pdf expected/cv-ar.txt
node check-text.mjs out/cv-en.pdf expected/cv-en.txt
cargo clippy --release -- -D warnings
```

The text check runs `pdftotext -enc UTF-8 PDF TXT`, writes exact extraction to `out/*.txt`, writes per-phrase JSON to `out/*.check.json`, and exits 1 for any missing or reordered phrase (2 for tool/usage failure). On Windows it uses the Git installation's executable specified in the task. Override `PDFTOTEXT` to test another extractor. Only whitespace and bidi controls are ignored for matching; Arabic letters, combining marks, punctuation and word order remain significant. `found-but-reordered` means a same-length window with identical character counts but a different order; candidate lines for missing phrases are diagnostics, never a pass. The check reports its full raw extraction as JSON-escaped text when it fails.

The output PDF/PNG are from the original fixture, not a benchmark revision. The CLI performs one cold compilation, then five warm compilations with a visible summary edit each time in the same World. Cold means empty in-process Typst/comemo caches, not cold OS disk caches. Font loading/JSON parsing are reported separately as `world_setup_ms`. Compile timings include evaluation/layout only. PDF export and first-page PNG render+encode at 144 dpi are timed separately; warm pipeline timings include compile, PDF export, and PNG render/encode when requested, excluding disk writes. No claim about Tauri IPC/UI latency follows from these measurements.

## Exact direct dependencies

| Crate | Version |
| --- | --- |
| typst | 0.15.1 |
| typst-layout | 0.15.1 |
| typst-pdf | 0.15.1 |
| typst-render | 0.15.1 |
| comemo | 0.5.1 |
| serde_json | 1.0.157 |
| chrono | 0.4.46 |

All are exact `=` pins; `Cargo.lock` pins transitive dependencies. 0.15.1 was the latest non-yanked stable Typst family release returned by the crates.io sparse index on 2026-12-12. `typst-layout` exposes `PagedDocument` in 0.15.1. No `typst-kit` is needed.

## Fonts

IBM Plex Sans and IBM Plex Sans Arabic Regular/Bold are bundled with their common OFL license, immutable official IBM source URLs and SHA-256 hashes in `fonts/manifest.json`. Amiri Regular/Bold and its OFL license are also bundled for the mitigation test. To reproduce all font downloads with SHA-256 verification: `node fonts/download-fonts.mjs`. See `fonts/SOURCE.txt` for the IBM repository commit.

## Results

Measured results and extraction evidence follow.
### Decision

**Superseded:** see `docs/decisions/0001-stack.md` — Typst locked with harakat stripped by default; follow-up test without diacritics passed 11/12 (remaining failure was a leftover tanween). Original spike verdict: **Do not lock the stack for ATS-readable bilingual CV PDFs.** Rendering speed passes a practical live-preview test on this machine, but Arabic text extraction fails on both the requested executable and current Poppler. This is a successful diagnostic spike with a failed text-readability gate, not approval to start Tauri/React.

The result is consistent with the class of failures discussed in [Typst issue #4225](https://github.com/typst/typst/issues/4225) and [RTL selection issue #6352](https://github.com/typst/typst/issues/6352). These links provide context; the local PDFs and saved extraction output are the evidence for this spike.

### Machine and timings

Windows 11; Rust/Cargo 1.100.1, stable x86_64-pc-windows-msvc; Intel Core i9-12900H, 20 logical CPUs, 15.7 GiB RAM. Node 24.3.0 was used for downloads and the text-check script. One process per locale, five changed-input warm samples each, release mode; no concurrent Rust build during these measurements.

| Fixture | Cold compile ms | Warm min ms | Warm avg ms | Warm compile + PDF + PNG min/avg ms |
| --- | ---: | ---: | ---: | ---: |
| Arabic primary | 10.227 | 1.298 | 1.397 | 33.983 / 35.134 |
| English primary | 11.154 | 1.141 | 1.223 | 30.863 / 35.453 |

World setup: ar 30.472 ms, en 6.185 ms. First PDF export: ar 7.972 ms, en 8.116 ms. First PNG render/encode: ar 31.897 ms, en 34.858 ms. Font setup scans the four IBM faces plus the two bundled Amiri mitigation faces; the default PDFs embed only the four IBM faces. Raw five-sample timing logs: [Arabic](reports/cv-ar.timings.txt), [English](reports/cv-en.timings.txt).

As an explicit interpretation of "fast enough", these samples are comfortably below a 100 ms warm rendering budget, including PDF and first-page PNG generation. This is an engineering judgment for this one-page fixture, not a supplied product SLO or a multi-page/low-end-device benchmark.

### Gate results

| Command (from this directory) | Result |
| --- | --- |
| `cargo build --release` | PASS, MSVC linker available |
| `cargo run --release -- fixtures/cv-ar.json out/cv-ar.pdf --png out/cv-ar.png` | PASS, one A4 page |
| `cargo run --release -- fixtures/cv-en.json out/cv-en.pdf --png out/cv-en.png` | PASS, one A4 page |
| `node check-text.mjs out/cv-ar.pdf expected/cv-ar.txt` | FAIL, exit 1, 9/12 phrases |
| `node check-text.mjs out/cv-en.pdf expected/cv-en.txt` | FAIL, exit 1, 9/12 phrases |
| Same checks using Poppler 26.09.0 via `PDFTOTEXT` | FAIL, exit 1, 9/12 phrases each |
| `cargo clippy --release -- -D warnings` | UNAVAILABLE: cargo-clippy component is not installed |

`cargo fmt` was also unavailable because rustfmt is not installed. No toolchains or Visual Studio components were installed. Gates were run with `CARGO_HOME` pointing to this spike's ignored `.cargo-home` to keep writes in the authorized directory. Initial downloads used the optional local relay. Its temporary Cargo source override was removed after populating the normal crates.io cache.

### Arabic shaping, bidi, and extraction

Both final 1191 x 1684 PNGs were visually inspected. Joined Arabic glyphs, bold names, lam-alef, diacritics, and RTL bullets render legibly; no missing-glyph boxes or clipping were observed. `Digital Age`, URL, email, +966 phone, 2021–2024 and 35% are displayed as LTR runs inside the Arabic paragraph. LTR runs are boxed so the phone stays together; the paragraph wraps to two lines without splitting a contact value. Arabic sections are RTL and English bullets are LTR. The English list in the RTL CV is positioned towards the right by its surrounding layout; it reads LTR. This is a visual inspection, not native-Arabic typographic sign-off or a separate PDF-viewer accessibility test.

Text extraction is materially worse than the rendered image. Nine phrases pass in each primary language: Arabic name, English name, URL, email, phone, dates, percentage, and two English bullets. Both Arabic bullets with diacritics and the full mixed sentence fail. The requested executable duplicates letters/marks around diacritics. Poppler 26.09.0 additionally exposes reversed multi-codepoint clusters (for example الإدارة becomes اإلدارة, and لا becomes ال in extracted context), broken line placement of marks, and different mixed-run order. Modern Poppler also moves the standalone experience date to near the end of the Arabic text output. A correct embedded ToUnicode table is insufficient proof of machine readability: `pdffonts` reports all four IBM fonts embedded/subset with Unicode mappings, yet the extraction gate fails.

**Exact per-phrase statuses, uncorrected full extraction for every failure, and mitigation matrix:** [reports/extraction.md](reports/extraction.md). Raw UTF-8 outputs and check JSON are preserved under `reports/xpdf/` and `reports/poppler/`; these are reviewable evidence, not expected text altered to match a broken PDF.

### Mitigations tried

- Latest published Typst 0.15.1 is already the baseline; no older version was substituted.
- Explicit Arabic `lang` and `dir: rtl` are enabled in the baseline and Arabic subsection. Forcing Arabic runs to `en` as a negative control did not improve the gate.
- Setting `ligatures: false` did not improve the gate.
- Amiri Regular/Bold (bundled under OFL from an immutable Google Fonts commit) reduces duplicated characters, but the checker reports all three failures as `found-but-reordered`. Both PDFs still score 9/12 with both extractors.
- Current Poppler 26.09.0 independently confirms the failures; they are not confined to the old supplied Xpdf executable.

Reproduce variations, for example:

```powershell
$env:SPIKE_AR_FONT = "Amiri"
cargo run --release -- fixtures/cv-ar.json out/cv-ar-amiri.pdf
node check-text.mjs out/cv-ar-amiri.pdf expected/cv-ar.txt
Remove-Item Env:SPIKE_AR_FONT
# Other independent controls: SPIKE_AR_LANG=en; SPIKE_LIGATURES=false
```

Each control is tested independently for both fixtures. The optional environment settings affect in-memory JSON only. `ar_lang` controls language on Arabic runs; primary paragraph direction remains set by the fixture's `lang`.

### Open risks / not established

ATS acceptance is blocked; no production ATS service was tested. Resolving the extraction problem may require an upstream PDF logical-text/ActualText fix or a different PDF path and must be revalidated, including punctuation, diacritics and reading order. This spike does not patch Typst, change Arabic text to avoid the failures, rasterize the PDF, or add hidden replacement text. PDF/UA or PDF/A validation was not run; the default PDF is tagged but that does not establish accessibility/ATS correctness. Multi-page pagination, edit bursts, cancellation, cache memory growth, large data sets, UI/IPC latency and slower hardware remain unmeasured. Clippy could not be run. No Tauri, frontend, database, commit or issue update was made.

Additional reproducibility check: `cargo build --release --offline` passed after removing the temporary source override and stopping the relay (6m 18s dependency rebuild due to the registry source path change). Normal crates.io cache data remains in the ignored spike-local `.cargo-home`.
