// @vitest-environment node
import { describe, expect, it } from "vitest";
import { existing, exportedNames, filesMatching, readText } from "./scan";

describe("R1 purerequest uses the pureui tree model and editor primitives", () => {
  // AC-017 - structure: the app copies of the moved modules are gone
  it("should not keep the app copies of the moved tree, find, token and fs modules if pureui owns them", () => {
    expect(
      existing([
        "src/components/workspace/tree-dnd.tsx",
        "src/components/workspace/find-bar.tsx",
        "src/components/workspace/find-bar.stories.tsx",
        "src/components/workspace/editor-find.tsx",
        "src/components/workspace/token-suggestions.tsx",
        "src/components/workspace/token-suggestions.stories.tsx",
        "src/components/ui/hover-card.tsx",
        "src/lib/workspace/move.ts",
        "src/lib/workspace/tree-locate.ts",
        "src/lib/workspace/tree-select.ts",
        "src/lib/workspace/reconcile.ts",
        "src/lib/workspace/fs.ts",
        "src/lib/workspace/tauri-folder-picker.ts",
      ]),
    ).toEqual([]);
  });

  // AC-017 - structure: tree-edit.ts keeps only the purerequest-only tree ops
  it("should export only renameNode, duplicateNode, collectRequestIds and countDescendants from tree-edit.ts if pureui owns the generic tree ops", () => {
    expect(exportedNames("src/lib/workspace/tree-edit.ts")).toEqual([
      "collectRequestIds",
      "countDescendants",
      "duplicateNode",
      "renameNode",
    ]);
  });

  // AC-017 - structure: tree-nav.tsx keeps only the logging openContextMenuOnKey wrapper
  it("should export only openContextMenuOnKey from tree-nav.tsx if pureui owns the tree nav context", () => {
    expect(exportedNames("src/components/workspace/tree-nav.tsx")).toEqual([
      "openContextMenuOnKey",
    ]);
  });

  // AC-020, TC-032 - structure: no source, test or story imports a moved path or uses the app find class
  it("should not import a moved module or use the app find panel class if pureui owns them", () => {
    expect(
      filesMatching(
        /@\/components\/workspace\/(tree-dnd|find-bar|editor-find|token-suggestions)["']|@\/components\/ui\/hover-card["']|@\/lib\/workspace\/(move|tree-locate|tree-select|reconcile|fs|tauri-folder-picker)["']|cm-purerequest-find/,
      ),
    ).toEqual([]);
  });

  // AC-019 - structure: the CodeMirror packages pureui peers on are direct app dependencies
  it("should list @codemirror/search, @codemirror/state and @codemirror/view as direct dependencies if pureui peers on them", () => {
    const pkg = JSON.parse(readText("package.json")) as {
      dependencies: Record<string, string>;
    };
    expect(Object.keys(pkg.dependencies)).toEqual(
      expect.arrayContaining([
        "@codemirror/search",
        "@codemirror/state",
        "@codemirror/view",
      ]),
    );
  });
});
