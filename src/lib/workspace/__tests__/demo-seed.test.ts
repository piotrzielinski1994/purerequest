import { describe, expect, it } from "vitest";
import { demoFiles, demoTree } from "@/lib/workspace/demo-seed";
import { deserialize } from "@/lib/workspace/disk-format";

describe("demo seed", () => {
  // AC-003, AC-005, TC-005 - behavior: the seed survives the real disk format round-trip,
  // so the loader reads it back identically via deserialize.
  it("should round-trip the demo tree through serialize and deserialize", () => {
    const parsed = deserialize(demoFiles());

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.tree).toEqual(demoTree);
  });
});
