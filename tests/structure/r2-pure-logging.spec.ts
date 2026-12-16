// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readText } from "./scan";

function dependenciesSection(manifest: string): string {
  const start = manifest.indexOf("[dependencies]");
  const rest = manifest.slice(start + "[dependencies]".length);
  const next = rest.search(/^\[/m);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("R2 purerequest uses the pure-logging crate", () => {
  // AC-008, TC-009 - structure: manifest pins the shared crate, drops chrono, keeps tauri-plugin-log
  it("should depend on pure-logging at tag pure-logging-v0.2.0 without a direct chrono if the crate owns logging setup", () => {
    const deps = dependenciesSection(readText("src-tauri/Cargo.toml"));
    expect(deps).toMatch(
      /^pure-logging\s*=\s*\{[^}]*tag\s*=\s*"pure-logging-v0\.2\.0"/m,
    );
    expect(deps).not.toMatch(/^chrono\s*=/m);
    expect(deps).toMatch(/^tauri-plugin-log\s*=/m);
  });

  // AC-009, AC-010, TC-010 - structure: logging.rs keeps only the purerequest LogConfig and thin wrappers
  it("should keep only the purerequest LogConfig and thin wrappers in logging.rs if the crate owns logging setup", () => {
    const source = readText("src-tauri/src/logging.rs");
    expect(source).not.toMatch(
      /fn launch_log_name|fn current_launch_log_name|Builder::new|match level/,
    );
    expect(source).toMatch(/const LOGGING:\s*pure_logging::LogConfig/);
    expect(source).toMatch(/"purerequest"/);
    expect(source).toMatch(/pure_logging::init\(/);
    expect(source).toMatch(
      /#\[tauri::command\]\s*pub fn log_message\(level: String, message: String\)[^{]*\{[^}]*pure_logging::log_message\(/,
    );
  });

  // AC-013, TC-016 - structure: CLAUDE.md names the crate as the owner of logging setup
  it("should name the pure-logging crate in CLAUDE.md if the crate owns logging setup", () => {
    expect(readText("CLAUDE.md")).toMatch(/\bpure-logging\b/);
  });
});
