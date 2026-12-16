import { PANE_ACTION_IDS } from "@pziel/pureui";
import { describe, expect, it } from "vitest";

import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
  type ShortcutOverrides,
} from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";

const ACTION_IDS: ShortcutActionId[] = [
  "open-settings",
  "close-settings",
  "toggle-console",
  "clear-console",
  "clear-logs",
  "toggle-sidebar",
  "focus-sidebar",
  "focus-toggle-sidebar",
  "toggle-theme",
  "toggle-fullscreen",
  "next-request",
  "prev-request",
  "close-request",
  "close-other-requests",
  "close-all-requests",
  "new-request",
  "new-folder",
  "duplicate-node",
  "rename-node",
  "delete-node",
  "edit-node",
  "open-workspace",
  "send-request",
  "cancel-request",
  "save-active-editor",
  "add-environment",
  "delete-environment",
  "copy-as-code",
  "import-curl",
  "import-bruno",
  "import-postman",
  "import-openapi",
  "export-bruno",
  "export-postman",
  "export-openapi",
  "open-command-palette",
  "open-quick-open",
  "open-find",
  "collapse-folder",
  "expand-folder",
  "collapse-all-folders",
  "expand-all-folders",
  "panel-expand",
  "panel-shrink",
  ...PANE_ACTION_IDS,
  "tree-nav-down",
  "tree-nav-up",
  "tree-nav-first",
  "tree-nav-last",
  "tree-expand",
  "tree-collapse",
  "tree-activate",
  "tree-extend-down",
  "tree-extend-up",
  "tree-move-down",
  "tree-move-up",
  "tree-outdent",
  "tree-nest",
  "open-context-menu",
];

describe("SHORTCUT_ACTIONS registry", () => {
  // AC-001 — behavior
  it("should define every in-scope action exactly once", () => {
    const ids = SHORTCUT_ACTIONS.map((action) => action.id).sort();
    expect(ids).toEqual([...ACTION_IDS].sort());
  });
});

describe("resolveShortcuts", () => {
  // AC-002 — behavior
  it("should replace the registry default with a valid override list", () => {
    const overrides: ShortcutOverrides = { "toggle-console": ["Mod+K"] };

    const effective = resolveShortcuts(overrides);

    expect(effective["toggle-console"]).toEqual(["Mod+K"]);
  });

  // AC-007, E-3 — behavior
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

describe("findConflict", () => {
  // AC-006 — behavior
  it("should return the owning action id if another action holds the hotkey", () => {
    const effective = resolveShortcuts({});
    const closeRequestKey = effective["close-request"][0];

    const owner = findConflict(closeRequestKey, "toggle-console", effective);

    expect(owner).toBe("close-request");
  });
});
