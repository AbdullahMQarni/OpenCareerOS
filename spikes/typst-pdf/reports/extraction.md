# Extraction evidence - 2026-12-12

Baseline PDFs use IBM Plex Sans Arabic with `lang: "ar"`, RTL runs, tagged PDF defaults, and Typst 0.15.1. Both extractors were run against the exact same PDFs. Any reordered phrase is a gate failure.

| Variant | Xpdf ar | Xpdf en | Poppler ar | Poppler en |
| --- | --- | --- | --- | --- |
| IBM baseline | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL |
| Amiri | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL |
| Arabic runs forced to en (negative control) | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL |
| IBM ligatures disabled | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL | 9/12 FAIL |

Amiri removes much of the duplicated glyph/mark text but still reorders combining marks and mixed text. It does not pass. Explicit Arabic language is enabled in the baseline; forcing English does not help. Disabling ligatures does not help. Latest published Typst 0.15.1 was used throughout.

## Requested executable: Xpdf 4.00

| Expected phrase | Arabic-primary | English-primary |
| --- | --- | --- |
| سارة عبدالله المنصور | PASS: سارة عبدالله المنصور | PASS: سارة عبدالله المنصور |
| Sara Abdullah Almansour | PASS: Sara Abdullah Almansour | PASS: Sara Abdullah Almansour |
| طوّرتُ حلولًا لا تُعطِّل العمل بإذن الله. | FAIL: not found | FAIL: not found |
| حسّنتُ الإدارة والتواصل مع العملاء. | FAIL: not found | FAIL: not found |
| عملت لدى Digital Age خلال 2021–2024 وحققت نموًا بنسبة 35%. | FAIL: not found | FAIL: not found |
| https://example.com | PASS: https://example.com | PASS: https://example.com |
| sara@example.com | PASS: sara@example.com | PASS: sara@example.com |
| +966 5x xxx xxxx | PASS: +966 5x xxx xxxx | PASS: +966 5x xxx xxxx |
| 2021–2024 | PASS: 2021–2024 | PASS: 2021–2024 |
| 35% | PASS: 35% | PASS: 35% |
| Built bilingual reporting workflows. | PASS: Built bilingual reporting workflows. | PASS: Built bilingual reporting workflows. |
| Reduced manual reporting time by 35%. | PASS: Reduced manual reporting time by 35%. | PASS: Reduced manual reporting time by 35%. |

### ar: exact extraction

Raw UTF-8: [cv-ar.txt](xpdf/cv-ar.txt). Per-phrase results and raw candidate lines: [JSON](xpdf/cv-ar.check.json). The full output below is JSON escaped, with bidi controls made explicit. No letters, combining marks, punctuation or whitespace have been corrected. It includes all failing phrases in their extracted context.

```text
"\u202b\u202asara@example.com\u202c\u202c \u202b\u202a+966 5x xxx xxxx\u202c\u202c \u202b\u202ahttps://example.com\u202c\u202c \u202bجدة\u202a ،\u202cالمملكة العربية السعودية\u202c\r\n\r\n\u202bسارة عبدالله المنصور\u202c\r\n\u202b\u202aSara Abdullah Almansour\u202c\u202c\r\n\u202bأخصائية عمليات رقمية\u202c\r\n\r\n\u202bالملخص المهني\u202c\r\n\u202bأخصائية عمليات رقمية بخبرة في تحسين إجراءات العمل وإعداد التقارير باللغتين العربية والإنجليزية\u202a .\u202cهذه سيرة لشخصية خيالية\u202c \u202bلاختبار العرض والاستخراج\u202a.\u202c\u202c\r\n\r\n\u202b\u202a2021–2024\u202c\u202c\r\n\r\n\u202bالخبرة المهنية\u202c\r\n\u202bأخصائية عمليات رقمية\u202c\r\n\r\n\u202bعملت لدى \u202a Digital Age\u202cخلال \u202a 2021–2024\u202cوحققت نمً وًوا بنسبة \u202a .35%\u202cللتواصل\u202a sara@example.com :\u202cأو\u202c \u202b\u202a ،+966 5x xxx xxxx\u202cوالموقع \u202a.https://example.com\u202c\u202c\r\n\r\n\u202bإنجازات بالعربية\u202c\r\n\u202b• طّ ّوورُ تُت حلواًلاًل لا ُ ُتتعّ ّطِِطل العمل بإذن الله\u202a.\u202c\u202c\r\n\r\n\u202b• حّ ّسسنُ ُتت الإدارة والتواصل مع العملاء\u202a.\u202c\u202c \u202b• أعددُ ُتت تقارير شهرية لفريق من \u202a 12\u202cموظً فًفا\u202a.\u202c\u202c\r\n\r\n\u202b\u202aEnglish achievements\u202c\u202c\r\n\u202b\u202a• Built bilingual reporting workflows.\u202c\u202c\r\n\r\n\u202b\u202a• Improved delivery quality across 12 teams.\u202c\u202c\r\n\r\n\u202b\u202a• Reduced manual reporting time by 35%.\u202c\u202c\r\n\r\n\u202bالتعليم\u202c\r\n\u202bبكالوريوس نظم المعلومات\u202a ،\u202cجامعة افتراضية\u202a2020 ،\u202c\u202c\r\n\r\n\u202bالمهارات\u202c\r\n\u202bتحليل البيانات\u202a ،\u202cإدارة المشاريع\u202a ،\u202cالعربية والإنجليزية\u202c\r\n\r\n\f"
```

Readable view (bidi controls removed only):

```text
sara@example.com +966 5x xxx xxxx https://example.com جدة ،المملكة العربية السعودية

سارة عبدالله المنصور
Sara Abdullah Almansour
أخصائية عمليات رقمية

الملخص المهني
أخصائية عمليات رقمية بخبرة في تحسين إجراءات العمل وإعداد التقارير باللغتين العربية والإنجليزية .هذه سيرة لشخصية خيالية لاختبار العرض والاستخراج.

2021–2024

الخبرة المهنية
أخصائية عمليات رقمية

عملت لدى  Digital Ageخلال  2021–2024وحققت نمً وًوا بنسبة  .35%للتواصل sara@example.com :أو  ،+966 5x xxx xxxxوالموقع .https://example.com

إنجازات بالعربية
• طّ ّوورُ تُت حلواًلاًل لا ُ ُتتعّ ّطِِطل العمل بإذن الله.

• حّ ّسسنُ ُتت الإدارة والتواصل مع العملاء. • أعددُ ُتت تقارير شهرية لفريق من  12موظً فًفا.

English achievements
• Built bilingual reporting workflows.

• Improved delivery quality across 12 teams.

• Reduced manual reporting time by 35%.

التعليم
بكالوريوس نظم المعلومات ،جامعة افتراضية2020 ،

المهارات
تحليل البيانات ،إدارة المشاريع ،العربية والإنجليزية


```

### en: exact extraction

Raw UTF-8: [cv-en.txt](xpdf/cv-en.txt). Per-phrase results and raw candidate lines: [JSON](xpdf/cv-en.check.json). The full output below is JSON escaped, with bidi controls made explicit. No letters, combining marks, punctuation or whitespace have been corrected. It includes all failing phrases in their extracted context.

```text
"\u202bسارة عبدالله المنصور\u202c\r\nSara Abdullah Almansour\r\nDigital Operations Specialist\r\n\r\nsara@example.com +966 5x xxx xxxx\r\nhttps://example.com Jeddah, Saudi Arabia\r\n\r\nProfile\r\nDigital operations specialist improving workflows and bilingual reporting in Arabic and English. This fictional CV tests rendering and machine-readable text extraction.\r\n\r\nExperience\r\nDigital Operations Specialist\r\n\r\n2021–2024\r\n\r\n\u202b أو\u202csara@example.com :\u202b للتواصل\u202c.35% \u202b وحققت نمً ًووا بنسبة\u202c2021–2024 \u202b خلال\u202cDigital Age \u202bعملت لدى\u202c .https://example.com \u202b والموقع\u202c،+966 5x xxx xxxx\r\n\r\nArabic achievements\r\n.\u202b• طّ وّورُ ُتت حلوالاًًل لا ُ تُتعّ ِّطِطل العمل بإذن الله\u202c\r\n\r\n.\u202b• حّ ّسسنُ ُتت الإدارة والتواصل مع العملاء\u202c .\u202b موظً ًففا\u202c12 \u202b• أعددُ تُت تقارير شهرية لفريق من\u202c\r\n\r\nEnglish achievements\r\n• Built bilingual reporting workflows.\r\n\r\n• Improved delivery quality across 12 teams.\r\n\r\n• Reduced manual reporting time by 35%.\r\n\r\nEducation\r\nBSc Information Systems, Fictional University, 2020\r\n\r\nSkills\r\nData analysis, project management, Arabic and English\r\n\r\n\f"
```

Readable view (bidi controls removed only):

```text
سارة عبدالله المنصور
Sara Abdullah Almansour
Digital Operations Specialist

sara@example.com +966 5x xxx xxxx
https://example.com Jeddah, Saudi Arabia

Profile
Digital operations specialist improving workflows and bilingual reporting in Arabic and English. This fictional CV tests rendering and machine-readable text extraction.

Experience
Digital Operations Specialist

2021–2024

 أوsara@example.com : للتواصل.35%  وحققت نمً ًووا بنسبة2021–2024  خلالDigital Age عملت لدى .https://example.com  والموقع،+966 5x xxx xxxx

Arabic achievements
.• طّ وّورُ ُتت حلوالاًًل لا ُ تُتعّ ِّطِطل العمل بإذن الله

.• حّ ّسسنُ ُتت الإدارة والتواصل مع العملاء . موظً ًففا12 • أعددُ تُت تقارير شهرية لفريق من

English achievements
• Built bilingual reporting workflows.

• Improved delivery quality across 12 teams.

• Reduced manual reporting time by 35%.

Education
BSc Information Systems, Fictional University, 2020

Skills
Data analysis, project management, Arabic and English


```
## Additional cross-check: Poppler 26.09.0

| Expected phrase | Arabic-primary | English-primary |
| --- | --- | --- |
| سارة عبدالله المنصور | PASS: سارة عبدالله المنصور | PASS: سارة عبدالله المنصور |
| Sara Abdullah Almansour | PASS: Sara Abdullah Almansour | PASS: Sara Abdullah Almansour |
| طوّرتُ حلولًا لا تُعطِّل العمل بإذن الله. | FAIL: not found | FAIL: not found |
| حسّنتُ الإدارة والتواصل مع العملاء. | FAIL: not found | FAIL: not found |
| عملت لدى Digital Age خلال 2021–2024 وحققت نموًا بنسبة 35%. | FAIL: not found | FAIL: not found |
| https://example.com | PASS: https://example.com | PASS: https://example.com |
| sara@example.com | PASS: sara@example.com | PASS: sara@example.com |
| +966 5x xxx xxxx | PASS: +966 5x xxx xxxx | PASS: +966 5x xxx xxxx |
| 2021–2024 | PASS: 2021–2024 | PASS: 2021–2024 |
| 35% | PASS: 35% | PASS: 35% |
| Built bilingual reporting workflows. | PASS: Built bilingual reporting workflows. | PASS: Built bilingual reporting workflows. |
| Reduced manual reporting time by 35%. | PASS: Reduced manual reporting time by 35%. | PASS: Reduced manual reporting time by 35%. |

### ar: exact extraction

Raw UTF-8: [cv-ar.txt](poppler/cv-ar.txt). Per-phrase results and raw candidate lines: [JSON](poppler/cv-ar.check.json). The full output below is JSON escaped, with bidi controls made explicit. No letters, combining marks, punctuation or whitespace have been corrected. It includes all failing phrases in their extracted context.

```text
"\u202bسارة عبدالله المنصور\u202c\r\n\u202b\u202aSara Abdullah Almansour\u202c\u202c\r\n\u202bأخصائية عمليات رقمية\u202c\r\n\r\n\u202b\u202asara@example.com\u202c\u202c\r\n\u202b\u202a+966 5x xxx xxxx\u202c\u202c\r\n\u202b\u202ahttps://example.com\u202c\u202c\r\n\u202bجدة\u202a ،\u202cالمملكة العربية السعودية\u202c\r\n\r\n\u202bالملخص المهين\u202c\r\n\u202bأخصائية عمليات رقمية بخربة يف تحسني إجراءات العمل وإعداد التقارير باللغتني العربية واإلنجلزيية\u202a .\u202cهذه سرية لشخصية خيالية\u202c\r\n\u202bالختبار العرض واالستخراج\u202a.\u202c\u202c\r\n\r\n\u202bالخربة المهنية\u202c\r\n\u202bأخصائية عمليات رقمية\u202c\r\n\u202bعملت لدى \u202a Digital Age\u202cخالل \u202a 2021–2024\u202cوحققت نمًوًو ا بنسبة \u202a .35%\u202cللتواصل\u202a sara@example.com :\u202cأو\u202c\r\n\u202b\u202a ،+966 5x xxx xxxx\u202cوالموقع \u202a.https://example.com\u202c\u202c\r\n\r\n\u202bإنجازات بالعربية\u202c\r\n\r\n\u202bاًل\u202c\r\n\u202b• طّوّو رُتُت\u202c\r\n\u202bحلواًل ال ُتُتعِّطِّط ل العمل بإذن الله\u202a.\u202c\u202c\r\n\u202b• حّسّس نُتُت اإلدارة والتواصل مع العمالء\u202a.\u202c\u202c\r\n\u202bًف\u202c\r\n\u202bموظًفا\u202a.\u202c\u202c\r\n\u202b• أعددُتُت تقارير شهرية لفريق من \u202a12\u202c\u202c\r\n\r\n\u202b\u202aEnglish achievements\u202c\u202c\r\n\u202b\u202a• Built bilingual reporting workflows.\u202c\u202c\r\n\u202b\u202a• Improved delivery quality across 12 teams.\u202c\u202c\r\n\u202b\u202a• Reduced manual reporting time by 35%.\u202c\u202c\r\n\r\n\u202bالتعليم\u202c\r\n\u202bبكالوريوس نظم المعلومات\u202a ،\u202cجامعة افرتاضية\u202a2020 ،\u202c\u202c\r\n\r\n\u202bالمهارات\u202c\r\n\u202bتحليل البيانات\u202a ،\u202cإدارة المشاريع\u202a ،\u202cالعربية واإلنجلزيية\u202c\r\n\r\n\u202b\u202a2021–2024\u202c\u202c\r\n\r\n\f"
```

Readable view (bidi controls removed only):

```text
سارة عبدالله المنصور
Sara Abdullah Almansour
أخصائية عمليات رقمية

sara@example.com
+966 5x xxx xxxx
https://example.com
جدة ،المملكة العربية السعودية

الملخص المهين
أخصائية عمليات رقمية بخربة يف تحسني إجراءات العمل وإعداد التقارير باللغتني العربية واإلنجلزيية .هذه سرية لشخصية خيالية
الختبار العرض واالستخراج.

الخربة المهنية
أخصائية عمليات رقمية
عملت لدى  Digital Ageخالل  2021–2024وحققت نمًوًو ا بنسبة  .35%للتواصل sara@example.com :أو
 ،+966 5x xxx xxxxوالموقع .https://example.com

إنجازات بالعربية

اًل
• طّوّو رُتُت
حلواًل ال ُتُتعِّطِّط ل العمل بإذن الله.
• حّسّس نُتُت اإلدارة والتواصل مع العمالء.
ًف
موظًفا.
• أعددُتُت تقارير شهرية لفريق من 12

English achievements
• Built bilingual reporting workflows.
• Improved delivery quality across 12 teams.
• Reduced manual reporting time by 35%.

التعليم
بكالوريوس نظم المعلومات ،جامعة افرتاضية2020 ،

المهارات
تحليل البيانات ،إدارة المشاريع ،العربية واإلنجلزيية

2021–2024


```

### en: exact extraction

Raw UTF-8: [cv-en.txt](poppler/cv-en.txt). Per-phrase results and raw candidate lines: [JSON](poppler/cv-en.check.json). The full output below is JSON escaped, with bidi controls made explicit. No letters, combining marks, punctuation or whitespace have been corrected. It includes all failing phrases in their extracted context.

```text
"\u202bسارة عبدالله المنصور\u202c\r\nSara Abdullah Almansour\r\nDigital Operations Specialist\r\n\r\nsara@example.com\r\n+966 5x xxx xxxx\r\nhttps://example.com\r\nJeddah, Saudi Arabia\r\n\r\nProfile\r\nDigital operations specialist improving workflows and bilingual reporting in Arabic and English. This\r\nfictional CV tests rendering and machine-readable text extraction.\r\n\r\nExperience\r\nDigital Operations Specialist\r\n\r\n2021–2024\r\n\r\n\u202b أو\u202csara@example.com :\u202b للتواصل\u202c.35% \u202b وحققت نمًوًو ا بنسبة\u202c2021–2024 \u202b خالل\u202cDigital Age \u202bعملت لدى\u202c\r\n.https://example.com \u202b والموقع\u202c،+966 5x xxx xxxx\r\n\r\nArabic achievements\r\n\r\n\u202bاًل\u202c\r\n\u202b• طّوّو رُتُت\u202c\r\n.\u202bحلواًل ال ُتُتعِّطِّط ل العمل بإذن الله\u202c\r\n.\u202b• حّسّس نُتُت اإلدارة والتواصل مع العمالء\u202c\r\n\r\n\u202bًف\u202c\r\n.\u202bموظًفا\u202c\r\n12 \u202b• أعددُتُت تقارير شهرية لفريق من\u202c\r\n\r\nEnglish achievements\r\n• Built bilingual reporting workflows.\r\n• Improved delivery quality across 12 teams.\r\n• Reduced manual reporting time by 35%.\r\n\r\nEducation\r\nBSc Information Systems, Fictional University, 2020\r\n\r\nSkills\r\nData analysis, project management, Arabic and English\r\n\r\n\f"
```

Readable view (bidi controls removed only):

```text
سارة عبدالله المنصور
Sara Abdullah Almansour
Digital Operations Specialist

sara@example.com
+966 5x xxx xxxx
https://example.com
Jeddah, Saudi Arabia

Profile
Digital operations specialist improving workflows and bilingual reporting in Arabic and English. This
fictional CV tests rendering and machine-readable text extraction.

Experience
Digital Operations Specialist

2021–2024

 أوsara@example.com : للتواصل.35%  وحققت نمًوًو ا بنسبة2021–2024  خاللDigital Age عملت لدى
.https://example.com  والموقع،+966 5x xxx xxxx

Arabic achievements

اًل
• طّوّو رُتُت
.حلواًل ال ُتُتعِّطِّط ل العمل بإذن الله
.• حّسّس نُتُت اإلدارة والتواصل مع العمالء

ًف
.موظًفا
12 • أعددُتُت تقارير شهرية لفريق من

English achievements
• Built bilingual reporting workflows.
• Improved delivery quality across 12 teams.
• Reduced manual reporting time by 35%.

Education
BSc Information Systems, Fictional University, 2020

Skills
Data analysis, project management, Arabic and English


```

## Provenance and limits

Requested executable: `C:/Program Files/Git/mingw64/bin/pdftotext.exe`, self-reported Xpdf 4.00. Additional Poppler binaries downloaded from https://github.com/oschwartz10612/poppler-windows/releases/tag/v26.09.0-0 (Windows build distribution; temporary tools excluded from source control). Upstream: https://poppler.freedesktop.org/.

Modern Poppler puts the standalone Arabic experience date near the end of the extracted document and splits combining marks into separate lines. English-primary mixed RTL paragraphs are extracted in a substantially different order from the logical source. These are ATS risks beyond the 12 phrase checks. Both extractors can find the URL/email/phone in the header; their presence alone does not demonstrate correct extraction of the mixed paragraph.
