// @vitest-environment node
import { describe, expect, it } from "vitest";
import { filesMatching, readText } from "./scan";

describe("R3 purerequest takes ThemeMode and PanelLayout from pureui", () => {
  // AC-001, TC-001 - structure: no app declaration of the two types
  it("should not declare ThemeMode or PanelLayout if pureui exports them", () => {
    expect(
      filesMatching(/^export type (ThemeMode|PanelLayout)\s*=/m, ["src"]),
    ).toEqual([]);
  });

  // AC-001, TC-002 - structure: settings.ts re-exports both from pureui so importers compile unchanged
  it("should re-export ThemeMode and PanelLayout from @pziel/pureui in settings.ts if the app copies are gone", () => {
    const reexports = [
      ...readText("src/lib/settings/settings.ts").matchAll(
        /export\s+type\s*\{([^}]*)\}\s*from\s*["']@pziel\/pureui["']/g,
      ),
    ].map((match) => match[1]);
    expect(reexports.some((names) => /\bThemeMode\b/.test(names))).toBe(true);
    expect(reexports.some((names) => /\bPanelLayout\b/.test(names))).toBe(true);
  });
});
