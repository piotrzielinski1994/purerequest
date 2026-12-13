import { describe, expect, it } from "vitest";

import { serialize } from "@/lib/workspace/disk-format";
import { createInMemoryWorkspaceFs } from "@/lib/workspace/in-memory-fs";
import type { RequestNode, TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";

const request = (id: string, name = id): RequestNode => ({
  kind: "request",
  id,
  name,
  method: "GET",
  url: `https://example.test/${name}`,
  body: emptyBody(),
  params: emptyParams(),
  config: {},
});

const PATH = "/tmp/ws";

describe("in-memory writeEnv", () => {
  // AC-014 - behavior: writeEnv stores the .env content under files[".env"].
  it('should store the env content so a later read returns it as files[".env"]', async () => {
    const tree: TreeNode[] = [request("r1", "Solo")];
    const fs = createInMemoryWorkspaceFs({ [PATH]: serialize(tree) });

    await fs.writeEnv(PATH, "TOKEN=abc123\nHOST=localhost");

    const read = await fs.readWorkspace(PATH);
    expect(read.ok).toBe(true);
    if (!read.ok) {
      throw new Error(read.error);
    }
    expect(read.files[".env"]).toBe("TOKEN=abc123\nHOST=localhost");
  });

  // AC-014 - behavior: writeEnv does not clobber the rest of the file map.
  it("should leave the existing managed files intact if only .env is written", async () => {
    const tree: TreeNode[] = [request("r1", "Keep")];
    const files = serialize(tree);
    const fs = createInMemoryWorkspaceFs({ [PATH]: { ...files } });

    await fs.writeEnv(PATH, "TOKEN=zzz");

    const read = await fs.readWorkspace(PATH);
    if (!read.ok) {
      throw new Error(read.error);
    }
    // every previously-present managed file still has its original content
    Object.entries(files).forEach(([name, content]) => {
      expect(read.files[name]).toBe(content);
    });
    expect(read.files[".env"]).toBe("TOKEN=zzz");
  });
});
