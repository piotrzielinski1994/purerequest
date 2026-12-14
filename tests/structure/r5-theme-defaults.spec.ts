// @vitest-environment node
import { describe, expect, it } from "vitest";
import { existing, filesMatching } from "./scan";

describe("R5 purerequest uses the pureui theme defaults", () => {
  // AC-006, AC-010, TC-009, TC-014 - structure: the app defaults table and its test are gone, no importer or pointer left
  it("should not keep or import the app theme defaults if pureui owns DEFAULT_THEME_COLORS", () => {
    expect(
      existing([
        "src/lib/theme/theme-defaults.ts",
        "src/lib/theme/__tests__/theme-defaults.test.ts",
      ]),
    ).toEqual([]);
    expect(
      filesMatching(/lib\/theme\/theme-defaults\b/, ["src", "tests"]),
    ).toEqual([]);
  });

  // AC-008, TC-012 - structure: no app declaration of the token-name unions
  it("should not declare AppTokenName or EditorTokenName if pureui exports them", () => {
    expect(
      filesMatching(/^export type (AppTokenName|EditorTokenName)\s*=/m, [
        "src",
      ]),
    ).toEqual([]);
  });
});
