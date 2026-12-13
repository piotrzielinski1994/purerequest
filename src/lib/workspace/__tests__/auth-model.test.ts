import { describe, expect, it } from "vitest";

import { authOf, emptyAuth } from "@/lib/workspace/model";

describe("emptyAuth", () => {
  // behavior: a fresh auth is inherit-active with both variant slots blank.
  it("should default to inherit with blank bearer and basic slots", () => {
    expect(emptyAuth()).toEqual({
      active: "inherit",
      types: { bearer: { token: "" }, basic: { username: "", password: "" } },
    });
  });
});

describe("authOf", () => {
  // behavior: bearer fills only the bearer slot; basic stays blank.
  it("should fill only the bearer slot for a bearer auth", () => {
    const auth = authOf({ active: "bearer", token: "t" });

    expect(auth.active).toBe("bearer");
    expect(auth.types.bearer).toEqual({ token: "t" });
    expect(auth.types.basic).toEqual({ username: "", password: "" });
  });

  // behavior: basic fills only the basic slot; bearer stays blank.
  it("should fill only the basic slot for a basic auth", () => {
    const auth = authOf({ active: "basic", username: "u", password: "p" });

    expect(auth.active).toBe("basic");
    expect(auth.types.basic).toEqual({ username: "u", password: "p" });
    expect(auth.types.bearer).toEqual({ token: "" });
  });
});
