import { invoke } from "@tauri-apps/api/core";

const MIN_REDACTED_LENGTH = 4;
const MASK = "***";

let redactions: readonly string[] = [];

export function hasTauriHost(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function setLogRedactions(values: readonly string[]): void {
  redactions = [...new Set(values)]
    .filter((value) => value.length >= MIN_REDACTED_LENGTH)
    .sort((a, b) => b.length - a.length);
  if (!hasTauriHost()) {
    return;
  }
  try {
    Promise.resolve(invoke("set_log_redactions", { values: redactions })).catch(
      () => {},
    );
  } catch {
    return;
  }
}

export function redact(text: string): string {
  return redactions.reduce(
    (masked, value) => masked.split(value).join(MASK),
    text,
  );
}
