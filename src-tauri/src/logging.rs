const LOGGING: pure_logging::LogConfig =
    pure_logging::LogConfig::new("purerequest", module_path!()).with_format(redacting_format);

fn redacting_format(
    out: pure_logging::FormatCallback,
    message: &std::fmt::Arguments,
    _record: &log::Record,
) {
    out.finish(format_args!(
        "{}",
        crate::redact::redact(&message.to_string())
    ));
}

pub fn init<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    pure_logging::init(app, &LOGGING);
}

#[tauri::command]
pub fn log_message(level: String, message: String) {
    pure_logging::log_message(&LOGGING, &level, &message);
}

#[tauri::command]
pub async fn read_launch_log() -> Result<Vec<pure_logging::LogRecord>, String> {
    pure_logging::read_launch_log(&LOGGING)
}

pub fn format_redactions(count: usize) -> String {
    format!("[app] log redactions set count={count}")
}

#[cfg(test)]
mod tests {
    use super::format_redactions;

    // behavior (AC-004, TC-010): the redaction line carries the count only, never a value.
    #[test]
    fn should_format_redactions_line_with_count_only() {
        assert_eq!(format_redactions(3), "[app] log redactions set count=3");
    }
}
