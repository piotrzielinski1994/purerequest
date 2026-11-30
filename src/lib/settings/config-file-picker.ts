import { isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

// Native single-file picker for a config-file path. Non-Tauri hosts (dev
// browser, jsdom tests) get null so the path stays a plain text field.
export async function pickConfigFile(): Promise<string | null> {
  if (!isTauri()) {
    return null;
  }
  const selected = await open({
    multiple: false,
    filters: [{ name: "JSON", extensions: ["json"] }],
  }).catch(() => null);
  return typeof selected === "string" ? selected : null;
}

// Native single-directory picker for the workspace path. Same null contract as
// pickConfigFile on non-Tauri hosts.
export async function pickWorkspaceFolder(): Promise<string | null> {
  if (!isTauri()) {
    return null;
  }
  const selected = await open({ directory: true, multiple: false }).catch(
    () => null,
  );
  return typeof selected === "string" ? selected : null;
}
