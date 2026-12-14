// @vitest-environment node
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { filesMatching } from "./scan";

describe("R4 purerequest uses the pureui window controller context", () => {
  // AC-005, TC-009 - structure: only the controller adapter and the toggle helper stay in src/lib/window
  it("should keep only window-controller.ts and toggle-fullscreen.ts in src/lib/window if pureui owns the context and sync", () => {
    expect(readdirSync("src/lib/window").sort()).toEqual([
      "__tests__",
      "toggle-fullscreen.ts",
      "window-controller.ts",
    ]);
  });

  // AC-005, TC-009 - structure: no importer of the deleted app files
  it("should not import the app window context or fullscreen sync if pureui owns them", () => {
    expect(
      filesMatching(
        /lib\/window\/window-(controller-context|fullscreen-sync)\b/,
        ["src", "tests", ".storybook"],
      ),
    ).toEqual([]);
  });
});
