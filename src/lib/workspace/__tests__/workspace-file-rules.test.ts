import { planReconcile } from "@pziel/pureui";
import { describe, expect, it } from "vitest";
import {
  type FileMap,
  WORKSPACE_FILE_RULES,
} from "@/lib/workspace/disk-format";

const MANIFEST = "purerequest.workspace.json";
const MANIFEST_TEXT = JSON.stringify({ schemaVersion: 6, name: "W" });

function folder(name: string) {
  return JSON.stringify({ name, order: 0 });
}

function req(name: string) {
  return JSON.stringify({ name, method: "GET", url: "https://x", order: 0 });
}

describe("purerequest workspace file rules on the shared reconcile (R1)", () => {
  // AC-017, AC-018, TC-011 - behavior: purerequest's rules keep a user-owned folder .env while its
  // folder subtree survives, remove it with a gone subtree, and keep unmanaged files
  it("should keep a folder .env while its subtree survives and remove it with a gone subtree if purerequest's rules drive the shared reconcile", () => {
    const current: FileMap = {
      [MANIFEST]: MANIFEST_TEXT,
      ".env": "R=r",
      "notes.txt": "n",
      "api/folder.json": folder("api"),
      "api/.env": "TOKEN=a",
      "api/sub/folder.json": folder("sub"),
      "api/sub/.env": "SUB=s",
      "bruno/folder.json": folder("bruno"),
      "bruno/.env": "B=b",
      "bruno/ping.req.json": req("ping"),
      "gone.req.json": req("gone"),
    };
    const next: FileMap = {
      [MANIFEST]: MANIFEST_TEXT,
      "api/folder.json": folder("api"),
      "api/sub/folder.json": folder("sub"),
    };

    const plan = planReconcile(current, next, WORKSPACE_FILE_RULES);

    expect([...plan.remove].sort()).toEqual([
      "bruno/.env",
      "bruno/folder.json",
      "bruno/ping.req.json",
      "gone.req.json",
    ]);
  });
});
