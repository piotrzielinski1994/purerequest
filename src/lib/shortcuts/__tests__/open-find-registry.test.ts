import { describe, expect, it } from "vitest";

import { resolveShortcuts } from "@/lib/shortcuts/resolve";

describe("resolveShortcuts with open-find", () => {
  // TC-005 (AC-001) — behavior: it is rebindable like every other action.
  it("should honor an override for open-find", () => {
    const effective = resolveShortcuts({ "open-find": ["Mod+Shift+F"] });

    expect(effective["open-find"]).toEqual(["Mod+Shift+F"]);
  });
});
