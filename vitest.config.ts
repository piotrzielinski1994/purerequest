import { createVitestConfig } from "@pziel/pureui/vitest";
import { mergeConfig } from "vitest/config";

export default mergeConfig(
  createVitestConfig({
    appUrl: import.meta.url,
    inlineDeps: ["codemirror-json-schema"],
  }),
  { test: { testTimeout: 30_000 } },
);
