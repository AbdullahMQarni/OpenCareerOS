// @name: Modern
// @description: Dark header band with saffron accents; single column, still ATS-readable.
// @languages: ar, en
//
// Same data contract as cv.typ (see docs/templates.md). Every size and gap
// comes from d.layout (already clamped by career-pdf).
#let d = json("data.json")
#let L = d.layout
#let arabic = d.language == "ar"
#let fs = L.font_size_pt * 1pt
#let margin = L.margin_mm * 1mm
#let ink = rgb("14120F")
#let on-ink = rgb("F2EBDD")
#let on-ink-muted = rgb("CFC6B5")
#let muted = rgb("5A544A")
#let saffron = rgb("E2A524")
#let accent = rgb("8A5A00")
#let tag-bg = rgb("F5EDE0")
#let arabic-re = regex("[\u{0600}-\u{06FF}]")
#let dir-of(s) = if s.contains(arabic-re) { rtl } else { ltr }
#let run(s) = text(dir: dir-of(s), s)
#let meta(body) = text(fill: muted, body)
#let sep = [#h(0.45em)·#h(0.45em)]

#set document(title: d.name, author: d.name, date: none)
#set page(paper: L.paper, margin: margin)
#set text(
  font: if arabic { ("IBM Plex Sans Arabic", "IBM Plex Sans") } else { ("IBM Plex Sans", "IBM Plex Sans Arabic") },
  fallback: false, size: fs, fill: ink,
  top-edge: "ascender", bottom-edge: "descender",
  lang: d.language, dir: if arabic { rtl } else { ltr },
)
#let leading = calc.max(L.line_height - 1.1, 0.02) * 1em
#set par(leading: leading, spacing: leading + 0.15em, justify: false)
#set align(start)
#set list(tight: true, marker: text(fill: accent)[•], indent: 0.2em, body-indent: 0.55em, spacing: leading)

#show heading: it => block(above: L.section_gap_pt * 1pt, below: 0.6 * fs, sticky: true)[
  #box(width: 0.3em, height: 1.05 * fs, fill: saffron, baseline: 0.15 * fs)
  #h(0.5em)
  #text(size: 1.2 * fs, weight: "bold", it.body)
]

// ---- Header: full-bleed ink band (outset paints into the page margin only) ----
#block(
  width: 100%,
  fill: ink,
  inset: (top: 0pt, bottom: 1.1 * fs),
  outset: (x: margin, top: margin),
  below: 0pt,
)[
  #set text(fill: on-ink)
  #align(if L.header_align == "center" { center } else { start })[
    #text(size: 2.3 * fs, weight: "bold", d.name)
    #if d.headline != "" {
      v(0.25 * fs, weak: true)
      block(text(size: 1.15 * fs, fill: saffron, weight: "bold", d.headline))
    }
    #if d.contact.len() > 0 {
      v(0.45 * fs, weak: true)
      block(text(size: 0.95 * fs, fill: on-ink-muted, d.contact.map(c => box(run(c))).join(sep)))
    }
  ]
]

#if d.summary != none and d.summary != "" {
  heading(if arabic { "الملخص المهني" } else { "Profile" })
  d.summary
}

// ---- Sections ----
#let entry-block(e, first) = block(above: if first { 0pt } else { L.entry_gap_pt * 1pt }, below: 0pt, breakable: true)[
  #if e.title != "" or e.dates != "" {
    grid(
      columns: (1fr, auto),
      column-gutter: 1em,
      text(weight: "bold", e.title),
      if e.dates != "" { text(fill: accent, weight: "bold", size: 0.95 * fs, run(e.dates)) },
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

#let chip(body) = box(fill: tag-bg, inset: (x: 0.5em, y: 0.25em), radius: 0.3em, body)

#for section in d.sections {
  heading(section.title)
  if section.kind == "skills" {
    // Category label, then skill chips. Chips stay plain text for ATS extraction.
    let groups = (:)
    let order = ()
    for e in section.entries {
      let k = e.subtitle
      if k not in groups { groups.insert(k, ()); order.push(k) }
      groups.insert(k, groups.at(k) + (e.title,))
    }
    for k in order {
      block(above: 0.45 * fs, below: 0pt)[
        #if k != "" [#text(weight: "bold", k)#h(0.6em)]
        #groups.at(k).map(chip).join(h(0.35em))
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
