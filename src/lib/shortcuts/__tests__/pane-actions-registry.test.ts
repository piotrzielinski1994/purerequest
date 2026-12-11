import { PANE_SHORTCUT_ACTIONS } from "@pziel/pureui";
import { describe, expect, it } from "vitest";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";

describe("SHORTCUT_ACTIONS pane actions", () => {
  it("should register every shared pane action with its pureui default", () => {
    const effective = resolveShortcuts({});

    for (const action of PANE_SHORTCUT_ACTIONS) {
      expect(SHORTCUT_ACTIONS.some((each) => each.id === action.id)).toBe(true);
      expect(effective[action.id]).toEqual([action.defaultHotkey]);
    }
  });

  it("should not share a default binding with any other action", () => {
    const effective = resolveShortcuts({});

    for (const action of PANE_SHORTCUT_ACTIONS) {
      expect(findConflict(action.defaultHotkey, action.id, effective)).toBe(
        null,
      );
    }
  });
});
