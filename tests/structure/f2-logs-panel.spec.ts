// @vitest-environment node
import { describe, expect, it } from "vitest";
import { existing, filesMatching, markdownSection } from "./scan";

describe("F2 purerequest uses the pureui LogsPanel", () => {
  // AC-017 - structure: the app log stream port is gone
  it("should not keep the app log stream module if pureui owns the log stream port", () => {
    expect(existing(["src/lib/logging/log-stream.ts"])).toEqual([]);
  });

  // AC-017, TC-024 - structure: no app copy of the log row, search input, class maps or stream factory
  it("should not define or import the app log viewer pieces if pureui owns the LogsPanel", () => {
    expect(
      filesMatching(
        /\bLogLineRow\b|\bLogSearchInput\b|\bLEVEL_BADGE_CLASS\b|\bSEARCH_SEGMENT_CLASS\b|\bcreateTauriLogStream\b|lib\/logging\/log-stream\b(?!-for-env)/,
        ["src", "tests"],
      ),
    ).toEqual([]);
  });

  // AC-018, TC-025 - structure: the CLAUDE.md Console vs Logs section points at the pureui viewer and stream
  it("should name LogsPanel and createPluginLogStream in the CLAUDE.md Console vs Logs section if pureui owns the viewer", () => {
    const section = markdownSection("CLAUDE.md", "Console vs Logs");
    expect(section).toMatch(/\bLogsPanel\b/);
    expect(section).toMatch(/\bcreatePluginLogStream\b/);
    expect(section).not.toMatch(/createTauriLogStream|log-stream\.ts/);
  });
});
