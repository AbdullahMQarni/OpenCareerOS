// @name: ATS
// @description: Single column, plain text order — safest for applicant tracking systems.
// @languages: ar, en
//
// OpenCareerOS CV — single column, ATS-friendly, plain.
// Every size and gap comes from d.layout (already clamped by career-pdf).
#let d = json("data.json")
#let L = d.layout
#let arabic = d.language == "ar"
#let fs = L.font_size_pt * 1pt
#let ink = rgb("14120F")
#let muted = rgb("5A544A")
#let accent = rgb("8A5A00")
#let rule-color = rgb("CBBFA9")
#let arabic-re = regex("[\u{0600}-\u{06FF}]")
#let dir-of(s) = if s.contains(arabic-re) { rtl } else { ltr }
#let run(s) = text(dir: dir-of(s), s)
#let meta(body) = text(fill: muted, body)
#let sep = [#h(0.45em)·#h(0.45em)]

#set document(title: d.name, author: d.name, date: none)
#set page(paper: L.paper, margin: L.margin_mm * 1mm)
#set text(
  font: if arabic { ("IBM Plex Sans Arabic", "IBM Plex Sans") } else { ("IBM Plex Sans", "IBM Plex Sans Arabic") },
  fallback: false, size: fs, fill: ink,
  top-edge: "ascender", bottom-edge: "descender",
  lang: d.language, dir: if arabic { rtl } else { ltr },
)
// Lines are measured ascender-to-descender (~1.1em for Plex/Plex Arabic), so
// line_height (pitch as a multiple of font size) maps to leading = L - 1.1em.
#let leading = calc.max(L.line_height - 1.1, 0.02) * 1em
#set par(leading: leading, spacing: leading + 0.15em, justify: false)
#set align(start)
#set list(tight: true, marker: [•], indent: 0.2em, body-indent: 0.55em, spacing: leading)

#show heading: it => block(above: L.section_gap_pt * 1pt, below: 0.55 * fs, sticky: true)[
  #text(size: 1.15 * fs, weight: "bold", fill: accent, it.body)
  #v(0.25 * fs, weak: true)
  #line(length: 100%, stroke: 0.5pt + rule-color)
]

// ---- Header ----
#align(if L.header_align == "center" { center } else { start })[
  #text(size: 2.1 * fs, weight: "bold", d.name)
  #if d.headline != "" {
    v(0.2 * fs, weak: true)
    block(text(size: 1.15 * fs, fill: muted, d.headline))
  }
  #if d.contact.len() > 0 {
    v(0.35 * fs, weak: true)
    block(text(size: 0.95 * fs, fill: muted, d.contact.map(c => box(run(c))).join(sep)))
  }
]

#if d.summary != none and d.summary != "" {
  heading(if arabic { "الملخص المهني" } else { "Summary" })
  d.summary
}

// ---- Sections ----
#let entry-block(e, first) = block(above: if first { 0pt } else { L.entry_gap_pt * 1pt }, below: 0pt, breakable: true)[
  #if e.title != "" or e.dates != "" {
    grid(
      columns: (1fr, auto),
      column-gutter: 1em,
      text(weight: "bold", e.title),
      if e.dates != "" { meta(run(e.dates)) },
    )
  }
  #if e.subtitle != "" {
    v(0.15 * fs, weak: true)
    block(meta(e.subtitle))
  }
  #if e.bullets.len() > 0 {
    v(0.3 * fs, weak: true)
    list(..e.bullets)
  }
]

#for section in d.sections {
  heading(section.title)
  if section.kind == "skills" {
    // Group skill names by category: "Category: a · b · c".
    let groups = (:)
    let order = ()
    for e in section.entries {
      let k = e.subtitle
      if k not in groups { groups.insert(k, ()); order.push(k) }
      groups.insert(k, groups.at(k) + (e.title,))
    }
    for k in order {
      block(above: 0.35 * fs, below: 0pt)[
        #if k != "" [#text(weight: "bold", k): ]
        #groups.at(k).join(sep)
      ]
    }
  } else if section.kind == "languages" {
    section.entries
      .map(e => if e.subtitle != "" [#text(weight: "bold", e.title) #meta[(#e.subtitle)]] else { text(weight: "bold", e.title) })
      .join(sep)
  } else {
    for (i, e) in section.entries.enumerate() {
      entry-block(e, i == 0)
    }
  }
}
