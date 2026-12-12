#let d = json("data.json")
#let arabic = d.language == "ar"
#set document(title: d.name, author: d.name, date: none)
#set page(paper: "a4", margin: (x: 18mm, y: 16mm))
#set text(
  font: if arabic { ("IBM Plex Sans Arabic", "IBM Plex Sans") } else { ("IBM Plex Sans", "IBM Plex Sans Arabic") },
  fallback: false, size: 10.5pt, fill: rgb("14120F"),
  lang: d.language, dir: if arabic { rtl } else { ltr },
)
#set align(if arabic { right } else { left })
#set par(leading: 0.65em)
#set heading(numbering: none)
#show heading: it => block(above: 12pt, below: 6pt)[#text(size: 13pt, weight: "bold", fill: rgb("8A5A00"), it.body)]
#let meta(body) = text(fill: rgb("5A544A"), body)

#text(size: 23pt, weight: "bold", d.name)
#parbreak()
#text(size: 12pt, d.headline)
#for item in d.contact {
  parbreak()
  meta(item)
}
#if d.summary != none and d.summary != "" {
  heading(if arabic { "الملخص المهني" } else { "Profile" })
  d.summary
}
#for section in d.sections {
  heading(section.title)
  for entry in section.entries {
    block(above: 7pt, below: 3pt, breakable: false)[
      #text(weight: "bold", entry.title)
      #if entry.subtitle != "" { parbreak(); meta(entry.subtitle) }
      #if entry.dates != "" { parbreak(); meta(text(dir: ltr, entry.dates)) }
    ]
    for bullet in entry.bullets { list(bullet) }
  }
}
