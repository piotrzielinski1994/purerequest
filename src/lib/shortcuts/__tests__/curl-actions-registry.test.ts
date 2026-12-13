import { describe, expect, it } from "vitest";

import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
} from "@/lib/shortcuts/registry";

function findAction(id: ShortcutActionId) {
  return SHORTCUT_ACTIONS.find((action) => action.id === id);
}

describe("SHORTCUT_ACTIONS curl actions (AC-001, AC-011)", () => {
  // AC-001 - behavior: the old copy-as-curl id/command no longer exists.
  it("should NOT register a copy-as-curl action anymore", () => {
    const action = findAction("copy-as-curl" as ShortcutActionId);

    expect(action).toBeUndefined();
  });
});
