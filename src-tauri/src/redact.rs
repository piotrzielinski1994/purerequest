use std::sync::RwLock;

const MIN_REDACTED_CHARS: usize = 4;
const MASK: &str = "***";

static REDACTIONS: RwLock<Vec<String>> = RwLock::new(Vec::new());

pub fn redaction_set(values: Vec<String>) -> Vec<String> {
    let mut kept: Vec<String> = values
        .into_iter()
        .filter(|value| value.chars().count() >= MIN_REDACTED_CHARS)
        .collect();
    kept.sort_by(|a, b| b.len().cmp(&a.len()).then_with(|| a.cmp(b)));
    kept.dedup();
    kept
}

pub fn mask(text: &str, values: &[String]) -> String {
    values.iter().fold(text.to_string(), |masked, value| {
        masked.replace(value.as_str(), MASK)
    })
}

pub fn redact(text: &str) -> String {
    let values = REDACTIONS
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    mask(text, &values)
}

#[tauri::command]
pub fn set_log_redactions(values: Vec<String>) {
    let set = redaction_set(values);
    let count = set.len();
    *REDACTIONS
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = set;
    log::info!("{}", crate::logging::format_redactions(count));
}

#[cfg(test)]
mod tests {
    use log::Level;

    use super::{mask, redact, redaction_set, set_log_redactions};
    use crate::command_logging_tests::{capture, records, unique};

    fn strings(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| value.to_string()).collect()
    }

    // behavior (AC-004, TC-008): values under 4 characters are dropped, duplicates collapse,
    // longest first.
    #[test]
    fn should_keep_distinct_values_of_4_or_more_chars_longest_first() {
        assert_eq!(
            redaction_set(strings(&["abcd", "abc", "", "s3cr3t-long", "abcd", "zz"])),
            strings(&["s3cr3t-long", "abcd"])
        );
    }

    // behavior (AC-004, TC-008): the 4-character floor counts characters, not bytes.
    #[test]
    fn should_keep_a_4_char_multibyte_value() {
        assert_eq!(redaction_set(strings(&["zażó"])), strings(&["zażó"]));
    }

    // behavior (AC-005, TC-009): every occurrence of every value is masked as ***.
    #[test]
    fn should_mask_every_occurrence_of_each_value() {
        let values = redaction_set(strings(&["s3cr", "s3cr3t-long"]));
        assert_eq!(
            mask(
                "send failed url=https://h/x?k=s3cr3t-long (s3cr, s3cr)",
                &values
            ),
            "send failed url=https://h/x?k=*** (***, ***)"
        );
    }

    // behavior (AC-005, TC-009): a text without a registered value is unchanged.
    #[test]
    fn should_leave_text_without_values_unchanged() {
        assert_eq!(
            mask("[http] send failed reason=timeout", &strings(&[])),
            "[http] send failed reason=timeout"
        );
    }

    // behavior (AC-004): the command replaces the registry and logs the count, never a value.
    #[test]
    fn should_replace_the_registry_and_log_the_count_only_if_set_log_redactions_is_called() {
        capture();
        let first = unique("first-secret");
        let second = unique("second-secret");
        let third = unique("third-secret");

        set_log_redactions(vec![first.clone(), second.clone(), "abc".to_string()]);
        set_log_redactions(vec![
            third.clone(),
            third.clone(),
            "zz".to_string(),
            String::new(),
        ]);

        assert_eq!(
            redact(&format!("a={first} b={second} c={third}")),
            format!("a={first} b={second} c=***")
        );
        let lines = records();
        assert!(lines
            .iter()
            .any(|(level, line)| *level == Level::Info
                && line == "[app] log redactions set count=2"));
        assert!(lines
            .iter()
            .any(|(level, line)| *level == Level::Info
                && line == "[app] log redactions set count=1"));
        assert!(!lines.iter().any(|(_, line)| line.contains(&first)
            || line.contains(&second)
            || line.contains(&third)));
    }
}
