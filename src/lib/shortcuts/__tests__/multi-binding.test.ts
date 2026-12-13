import { describe, expect, it } from "vitest";

import {
  SHORTCUT_ACTIONS,
  type ShortcutOverrides,
} from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";

describe("resolveShortcuts (array model)", () => {
  // AC-007 — behavior: every-entry-invalid list collapses to empty (no valid binding survives).
  it("should resolve to an empty list if every entry in the override is invalid", () => {
    const overrides: ShortcutOverrides = {
      "toggle-console": ["bogus!!", "also bad!!"],
    };

    const effective = resolveShortcuts(overrides);

    expect(effective["toggle-console"]).toEqual([]);
  });

  // AC-007 — behavior
  it("should ignore an override for an unknown action id and keep all defaults", () => {
    const overrides = {
      bogus: ["Mod+Q"],
    } as unknown as ShortcutOverrides;

    const effective = resolveShortcuts(overrides);

    expect(effective).not.toHaveProperty("bogus");
    SHORTCUT_ACTIONS.forEach((action) => {
      expect(effective[action.id]).toEqual([action.defaultHotkey]);
    });
  });
});

describe("findConflict (array model)", () => {
  // AC-006, TC-006 — behavior: the first (default) binding of another action is a conflict.
  it("should return the owning action id if another action's default holds the hotkey", () => {
    const effective = resolveShortcuts({});

    const owner = findConflict(
      effective["close-request"][0],
      "toggle-console",
      effective,
    );

    expect(owner).toBe("close-request");
  });
});
