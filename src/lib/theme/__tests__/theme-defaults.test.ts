/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { AppTokenName, EditorTokenName } from "@/lib/settings/settings";
import {
  APP_TOKENS,
  DEFAULT_THEME_COLORS,
  EDITOR_TOKENS,
} from "@/lib/theme/theme-defaults";

// Stage 2 - Themes feature. theme-defaults.ts is the single source of truth for
// the built-in (non-sparse) color values. App-token light values mirror the
// canonical `:root`, dark mirror `.dark`. Those tokens live in
// @pziel/pureui/styles/theme.css (imported by src/index.css); read it off disk
// to cross-check (vitest mocks css imports to empty, so a `?raw` import returns
// ""; the file-local node reference keeps node types out of the app's
// no-node-types tsconfig - learnings #137).
const nodeRequire = createRequire(import.meta.url);
const indexCss = readFileSync(
  nodeRequire.resolve("@pziel/pureui/styles/theme.css"),
  "utf8",
);

// All 18 app tokens (spec §5.2).
const EXPECTED_APP_TOKENS: AppTokenName[] = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
];

// All 9 editor-syntax tokens (spec §5.2).
const EXPECTED_EDITOR_TOKENS: EditorTokenName[] = [
  "caret",
  "selection",
  "gutter",
  "keyword",
  "string",
  "number",
  "property",
  "comment",
  "invalid",
];

// Pull a `--token: value;` declaration out of the `:root {...}` or `.dark {...}`
// block in index.css, whitespace-normalized.
function cssVar(block: ":root" | ".dark", token: string): string {
  const start = indexCss.indexOf(`${block} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  const body = indexCss.slice(start).split("}")[0];
  const match = body.match(new RegExp(`--${token}:\\s*([^;]+);`));
  expect(match).not.toBeNull();
  return (match![1] ?? "").trim();
}

const norm = (value: string): string => value.replace(/\s+/g, " ").trim();

describe("APP_TOKENS", () => {
  // AC-007, spec §5.2 - behavior
  it("should list exactly the 18 known app token names", () => {
    expect([...APP_TOKENS].sort()).toEqual([...EXPECTED_APP_TOKENS].sort());
    expect(APP_TOKENS).toHaveLength(18);
  });
});

describe("EDITOR_TOKENS", () => {
  // spec §5.2 - behavior (the editor tokens are exercised in Stage 3; here we
  // only assert the union/list shape exists).
  it("should list exactly the 9 known editor token names", () => {
    expect([...EDITOR_TOKENS].sort()).toEqual(
      [...EXPECTED_EDITOR_TOKENS].sort(),
    );
    expect(EDITOR_TOKENS).toHaveLength(9);
  });
});

describe("DEFAULT_THEME_COLORS app tokens", () => {
  // AC-007 - side-effect-contract: light values mirror index.css `:root`.
  it("should mirror the index.css :root --background for light background", () => {
    expect(norm(DEFAULT_THEME_COLORS.light.tokens.background)).toBe(
      norm(cssVar(":root", "background")),
    );
  });

  it("should mirror the index.css :root --primary for light primary", () => {
    expect(norm(DEFAULT_THEME_COLORS.light.tokens.primary)).toBe(
      norm(cssVar(":root", "primary")),
    );
  });

  // AC-007 - side-effect-contract: dark values mirror index.css `.dark`.
  it("should mirror the index.css .dark --background for dark background", () => {
    expect(norm(DEFAULT_THEME_COLORS.dark.tokens.background)).toBe(
      norm(cssVar(".dark", "background")),
    );
  });

  it("should mirror the index.css .dark --border alpha value for dark border", () => {
    // dark border ships with alpha (`oklch(1 0 0 / 10%)`) - it must survive verbatim.
    expect(norm(DEFAULT_THEME_COLORS.dark.tokens.border)).toBe(
      norm(cssVar(".dark", "border")),
    );
  });
});
