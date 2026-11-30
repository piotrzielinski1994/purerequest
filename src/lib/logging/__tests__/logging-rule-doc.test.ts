import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const claudeMd = readFileSync(resolve(process.cwd(), "CLAUDE.md"), "utf8");

function section(heading: string): string {
  const start = claudeMd.indexOf(`\n${heading}\n`);
  if (start === -1) {
    return "";
  }
  const rest = claudeMd.slice(start + heading.length + 2);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

const AREAS = [
  "[app]",
  "[workspace]",
  "[tree]",
  "[tabs]",
  "[http]",
  "[script]",
  "[import]",
  "[export]",
  "[settings]",
  "[shortcuts]",
  "[layout]",
  "[env]",
  "[window]",
  "[update]",
];

describe("CLAUDE.md logging rule (AC-017)", () => {
  // AC-017, TC-035 - behavior: the mandatory logging section states every rule.
  it("should hold a Logging (mandatory) section with each rule and a link to Console vs Logs", () => {
    const rule = section("## Logging (mandatory)");

    expect(rule).not.toBe("");
    expect(rule).toContain("@/lib/logging/log");
    expect(rule).toMatch(/tauri::command/);
    expect(rule).toContain("key=value");
    expect(rule).toMatch(/\bdebug\b/);
    expect(rule).toMatch(/header/i);
    expect(rule).toMatch(/body/i);
    expect(rule).toMatch(/env/i);
    expect(rule).toContain("#console-vs-logs");
    for (const area of AREAS) {
      expect(rule).toContain(area);
    }
  });

  // AC-017, TC-035 - behavior: Console vs Logs names the log facade as the way into the Logs tab.
  it("should name the log facade in the Console vs Logs section", () => {
    const consoleVsLogs = section("## Console vs Logs");

    expect(consoleVsLogs).toContain("@/lib/logging/log");
  });
});
