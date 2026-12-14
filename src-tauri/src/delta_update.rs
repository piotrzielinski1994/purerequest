use pure_delta_update::{UpdateSummary, UpdaterConfig};

const UPDATER: UpdaterConfig = UpdaterConfig::new("purerequest-updater", "[update] ");

#[tauri::command]
pub async fn update_check(app: tauri::AppHandle) -> Result<Option<UpdateSummary>, String> {
    pure_delta_update::check(&app, &UPDATER).await
}

#[tauri::command]
pub async fn update_install(app: tauri::AppHandle) -> Result<(), String> {
    pure_delta_update::install(&app, &UPDATER).await
}
