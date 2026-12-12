//! ATS-oriented text normalization (harakat stripping per stack decision).

/// Removes Arabic harakat U+064B..=U+0652 and U+0670 only.
pub fn ats_text(s: &str) -> String {
    s.chars()
        .filter(|c| {
            let cp = *c as u32;
            !((0x064B..=0x0652).contains(&cp) || cp == 0x0670)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::ats_text;

    const MARKS: [char; 9] = [
        '\u{064B}', '\u{064C}', '\u{064D}', '\u{064E}', '\u{064F}', '\u{0650}', '\u{0651}',
        '\u{0652}', '\u{0670}',
    ];

    #[test]
    fn strips_each_mark_individually() {
        for mark in MARKS {
            let base = 'ب';
            let s = format!("{base}{mark}");
            assert_eq!(ats_text(&s), "ب", "failed to strip {mark:?}");
        }
    }

    #[test]
    fn strips_stacked_marks() {
        let s = "ط\u{064E}\u{0648}\u{0651}\u{0650}\u{0631}\u{064E}\u{062A}\u{064F} \u{062D}\u{064E}\u{0644}\u{0648}\u{0644}\u{064B}\u{0627}";
        assert_eq!(ats_text(s), "طورت حلولا");
    }

    #[test]
    fn keeps_letters_latin_digits_lam_alef() {
        assert_eq!(ats_text("أإآؤئء"), "أإآؤئء");
        assert_eq!(ats_text("لا"), "لا");
        assert_eq!(ats_text("Hello 2024"), "Hello 2024");
    }
}
