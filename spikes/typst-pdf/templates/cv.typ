#let d = json("data.json")
#let arabic = d.lang == "ar"
#set document(title: d.name_en + " | CV", author: d.name_en)
#set page(paper: "a4", margin: (x: 18mm, y: 16mm))
#set text(font: ("IBM Plex Sans", d.ar_font), fallback: false, size: 10.5pt,
  lang: d.lang, dir: if arabic { rtl } else { ltr }, ligatures: d.ligatures)
#set par(leading: 0.65em)
#set heading(numbering: none)
#show heading: it => block(above: 12pt, below: 6pt)[#text(size: 13pt, weight: "bold", fill: rgb("194a60"), it.body)]
#let ar(body) = text(font: d.ar_font, lang: d.ar_lang, dir: rtl, body)
#let ltr-run(body) = box(text(lang: "en", dir: ltr, body))
#grid(columns: (1fr, 1fr), gutter: 12pt,
  [#ar(text(size: 23pt, weight: "bold", d.name_ar))\
   #text(size: 18pt, weight: "bold", d.name_en)\
   #d.role],
  align(if arabic { left } else { right })[
    #ltr-run(d.email)\
    #ltr-run(d.phone)\
    #ltr-run(d.url)\
    #d.location
  ],
)
#line(length: 100%, stroke: 0.6pt + rgb("194a60"))
#heading(d.labels.summary)
#d.summary
#heading(d.labels.experience)
#text(weight: "bold", d.role) #h(1fr) #ltr-run(d.dates)
#parbreak()
#ar[عملت لدى #ltr-run(d.company) خلال #ltr-run(d.dates) وحققت نموًا بنسبة #ltr-run(d.metric).
للتواصل: #ltr-run(d.email) أو #ltr-run(d.phone)، والموقع #ltr-run(d.url).]
#heading(d.labels.arabic)
#block[
  #set text(font: d.ar_font, lang: d.ar_lang, dir: rtl)
  #for item in d.bullets_ar { list(ar(item)) }
]
#heading(d.labels.english)
#block[
  #set text(lang: "en", dir: ltr)
  #for item in d.bullets_en { list(item) }
]
#heading(d.labels.education)
#d.education
#heading(d.labels.skills)
#d.skills