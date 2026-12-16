import { safeNormalize } from "@pziel/pureui";
import { describe, expect, it } from "vitest";

import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
} from "@/lib/shortcuts/registry";

// The defaults of the actions added so every UI action is also rebindable.
const ADDED_DEFAULTS: Partial<Record<ShortcutActionId, string>> = {
  "edit-node": "F4",
  "cancel-request": "Mod+.",
  "clear-console": "Mod+Alt+K",
  "clear-logs": "Mod+Alt+Shift+K",
  "add-environment": "Mod+Shift+A",
  "delete-environment": "Mod+Shift+Backspace",
};

describe("SHORTCUT_ACTIONS action coverage", () => {
  it("should bind each added action to its default hotkey", () => {
    const actual = Object.fromEntries(
      SHORTCUT_ACTIONS.filter((action) => action.id in ADDED_DEFAULTS).map(
        (action) => [action.id, action.defaultHotkey],
      ),
    );
    expect(actual).toEqual(ADDED_DEFAULTS);
  });

  it("should give every default a valid hotkey", () => {
    const invalid = SHORTCUT_ACTIONS.filter(
      (action) => safeNormalize(action.defaultHotkey) === null,
    ).map((action) => action.id);
    expect(invalid).toEqual([]);
  });

  it("should not repeat a default hotkey", () => {
    const seen = new Map<string, ShortcutActionId>();
    const duplicates = SHORTCUT_ACTIONS.flatMap((action) => {
      const key = String(safeNormalize(action.defaultHotkey));
      const first = seen.get(key);
      seen.set(key, action.id);
      return first ? [`${first} / ${action.id}`] : [];
    });
    expect(duplicates).toEqual([]);
  });
});
