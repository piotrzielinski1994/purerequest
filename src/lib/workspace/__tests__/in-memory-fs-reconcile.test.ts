import { describe, expect, it } from "vitest";
import {
  deserialize,
  type FileMap,
  serialize,
} from "@/lib/workspace/disk-format";
import { createInMemoryWorkspaceFs } from "@/lib/workspace/in-memory-fs";
import type { FolderNode, RequestNode, TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";

const PATH = "/ws";

const request = (id: string, name: string): RequestNode => ({
  kind: "request",
  id,
  name,
  method: "GET",
  url: `https://example.test/${name}`,
  body: emptyBody(),
  params: emptyParams(),
  config: {},
});

const folder = (
  id: string,
  name: string,
  children: TreeNode[],
): FolderNode => ({
  kind: "folder",
  id,
  name,
  config: {},
  children,
});

function folderDir(files: FileMap, name: string): string {
  const path = Object.keys(files).find(
    (key) =>
      key.endsWith("/folder.json") &&
      (JSON.parse(files[key]) as { name?: string }).name === name,
  );
  if (!path) {
    throw new Error(`folder ${name} not serialized`);
  }
  return path.slice(0, -"/folder.json".length);
}

describe("purerequest in-memory workspace fs (R1)", () => {
  // AC-018, TC-029 - behavior: the in-memory fs reconciles like the real disk: renaming another
  // folder keeps the api folder .env and an unmanaged file, and drops the old folder's files
  it("should keep a surviving folder .env and an unmanaged file and drop the renamed folder's old files if a tree renaming another folder is written", async () => {
    const before = serialize([
      folder("api", "Api", []),
      folder("old", "Old", [request("a", "Ping")]),
    ]);
    const apiEnv = `${folderDir(before, "Api")}/.env`;
    const fs = createInMemoryWorkspaceFs({
      [PATH]: { ...before, [apiEnv]: "TOKEN=a", "notes.txt": "n" },
    });

    await fs.writeWorkspace(
      PATH,
      serialize([
        folder("api", "Api", []),
        folder("old", "Renamed", [request("a", "Ping")]),
      ]),
    );
    const read = await fs.readWorkspace(PATH);

    if (!read.ok) {
      throw new Error(read.error);
    }
    expect(read.files[apiEnv]).toBe("TOKEN=a");
    expect(read.files["notes.txt"]).toBe("n");
    const reloaded = deserialize(read.files);
    if (!reloaded.ok) {
      throw new Error(reloaded.error);
    }
    expect(reloaded.tree.map((node) => node.name).sort()).toEqual([
      "Api",
      "Renamed",
    ]);
  });
});
