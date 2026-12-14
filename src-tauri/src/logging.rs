const LOGGING: pure_logging::LogConfig =
    pure_logging::LogConfig::new("purerequest", module_path!());

pub fn init<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    pure_logging::init(app, &LOGGING);
}

#[tauri::command]
pub fn log_message(level: String, message: String) {
    pure_logging::log_message(&LOGGING, &level, &message);
}
