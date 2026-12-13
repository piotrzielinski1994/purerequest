import { describe, expect, it } from "vitest";

import {
  configScopeJsonSchema,
  requestSettingsJsonSchema,
  themeColorsJsonSchema,
} from "@/lib/config-schema/json-schemas";

describe("generated config JSON schemas", () => {
  // AC-004 - behavior: the config-scope schema is a closed object.
  it("should generate a closed object schema for ConfigScope with the expected top-level keys", () => {
    const schema = configScopeJsonSchema as Record<string, unknown>;

    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
    const props = Object.keys(schema.properties as object);
    expect(props).toEqual(
      expect.arrayContaining([
        "variables",
        "environments",
        "headers",
        "auth",
        "scripts",
        "timeoutMs",
      ]),
    );
  });

  // AC-004 - behavior: the request-settings schema is a closed object with the doc keys.
  it("should generate a closed object schema for request settings with the expected top-level keys", () => {
    const schema = requestSettingsJsonSchema as Record<string, unknown>;

    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
    const props = Object.keys(schema.properties as object);
    // Config fields are FLAT at the top level now (no `config` wrapper).
    expect(props).toEqual(
      expect.arrayContaining([
        "name",
        "method",
        "url",
        "body",
        "params",
        "headers",
        "auth",
        "scripts",
        "variables",
      ]),
    );
    expect(props).not.toContain("config");
  });

  // AC-004 - behavior: the theme-colors schema is a closed object with light/dark.
  it("should generate a closed object schema for ThemeColors with light and dark keys", () => {
    const schema = themeColorsJsonSchema as Record<string, unknown>;

    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
    const props = Object.keys(schema.properties as object);
    expect(props).toEqual(expect.arrayContaining(["light", "dark"]));
  });
});
