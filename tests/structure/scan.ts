import { existsSync, readdirSync, readFileSync } from "node:fs";

const SKIPPED_DIRS = new Set([
  "node_modules",
  "structure",
  "target",
  "e2e-results",
]);
const SOURCE_FILE = /\.(ts|tsx|js|mjs|css)$/;
const DOC_HISTORY = /^docs\/(features\/|adr\.md$|learnings\.md$)/;

function walk(dir: string, file: RegExp): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return SKIPPED_DIRS.has(entry.name) ? [] : walk(path, file);
    }
    return file.test(entry.name) ? [path] : [];
  });
}

// Every app source/test/storybook file whose text matches `pattern` (this structure folder excluded,
// so the patterns below never match themselves).
export function filesMatching(
  pattern: RegExp,
  dirs: readonly string[] = ["src", "tests", ".storybook"],
): string[] {
  return dirs
    .flatMap((dir) => walk(dir, SOURCE_FILE))
    .filter((path) => pattern.test(readFileSync(path, "utf8")));
}

// Every current app doc (README.md, CLAUDE.md, docs/**/*.md) whose text matches `pattern`; the
// history docs (docs/features, adr.md, learnings.md) are skipped.
export function docsMatching(pattern: RegExp): string[] {
  return ["README.md", "CLAUDE.md", ...walk("docs", /\.md$/)]
    .filter((path) => existsSync(path) && !DOC_HISTORY.test(path))
    .filter((path) => pattern.test(readFileSync(path, "utf8")));
}

export function existing(paths: readonly string[]): string[] {
  return paths.filter((path) => existsSync(path));
}

export function readText(path: string): string {
  return readFileSync(path, "utf8");
}

// Names a module exports at top level (declarations and `export { ... }` lists).
export function exportedNames(path: string): string[] {
  const source = readText(path);
  const declared = [
    ...source.matchAll(
      /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+(\w+)/gm,
    ),
  ].map((match) => match[1]);
  const listed = [...source.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)]
    .flatMap((match) => match[1].split(","))
    .map(
      (name) =>
        name
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/)
          .pop() ?? "",
    )
    .filter((name) => name !== "");
  return [...declared, ...listed].sort();
}

// The body of one `## <title>` section of a markdown file (up to the next `## ` heading).
export function markdownSection(path: string, title: string): string {
  const text = readText(path);
  const start = text.indexOf(`## ${title}`);
  if (start === -1) {
    return "";
  }
  const rest = text.slice(start + title.length + 3);
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
}
