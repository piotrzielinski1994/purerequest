import { describe, expect, it } from "vitest";
import type {
  ConfigScope,
  FolderNode,
  RequestNode,
  TreeNode,
} from "@/lib/workspace/model";
import { authOf, emptyBody, emptyParams } from "@/lib/workspace/model";
// Imported even though it does not exist yet: the test must fail on the missing
// feature (module), not on a typo. Once update-config.ts ships, these assertions
// pin updateNodeConfig's purity + targeted replacement (AC-016).
import { updateNodeConfig } from "@/lib/workspace/update-config";

const request = (id: string, config: ConfigScope = {}): RequestNode => ({
  kind: "request",
  id,
  name: id,
  method: "GET",
  url: `https://example.test/${id}`,
  body: emptyBody(),
  params: emptyParams(),
  config,
});

const folder = (
  id: string,
  children: TreeNode[],
  config: ConfigScope = {},
): FolderNode => ({
  kind: "folder",
  id,
  name: id,
  config,
  children,
});

const findNode = (nodes: TreeNode[], id: string): TreeNode => {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    if (node.kind === "folder") {
      try {
        return findNode(node.children, id);
      } catch {
        // keep searching siblings
      }
    }
  }
  throw new Error(`node ${id} not found`);
};

describe("updateNodeConfig replaces the target node config", () => {
  // AC-016 - behavior: a request node's config is replaced by the given one.
  it("should replace only the target request's config if the id matches a request", () => {
    const tree: TreeNode[] = [
      request("r1", { variables: [{ key: "a", value: "1" }] }),
      request("r2", { variables: [{ key: "b", value: "2" }] }),
    ];
    const next: ConfigScope = {
      variables: [{ key: "a", value: "99" }],
      timeoutMs: 5000,
    };

    const result = updateNodeConfig(tree, "r1", next);

    expect(findNode(result, "r1").config).toEqual(next);
    // sibling untouched
    expect(findNode(result, "r2").config).toEqual({
      variables: [{ key: "b", value: "2" }],
    });
  });

  // AC-016 - behavior: works on a folder node too (one editor handles both).
  it("should replace only the target folder's config if the id matches a folder", () => {
    const tree: TreeNode[] = [
      folder("f1", [request("c1")], {
        variables: [{ key: "x", value: "old" }],
      }),
      folder("f2", [], { variables: [{ key: "y", value: "keep" }] }),
    ];
    const next: ConfigScope = {
      environments: [
        { name: "prod", variables: [{ key: "baseUrl", value: "https://api" }] },
      ],
    };

    const result = updateNodeConfig(tree, "f1", next);

    expect(findNode(result, "f1").config).toEqual(next);
    expect(findNode(result, "f2").config).toEqual({
      variables: [{ key: "y", value: "keep" }],
    });
  });

  // AC-016 - behavior: a deeply-nested node's config is replaced.
  it("should replace a nested node's config if it is several folders deep", () => {
    const tree: TreeNode[] = [
      folder("root", [
        folder(
          "mid",
          [request("deep", { variables: [{ key: "d", value: "old" }] })],
          {
            variables: [{ key: "m", value: "1" }],
          },
        ),
      ]),
    ];
    const next: ConfigScope = {
      auth: authOf({ active: "bearer", token: "{{tok}}" }),
    };

    const result = updateNodeConfig(tree, "deep", next);

    expect(findNode(result, "deep").config).toEqual(next);
  });
});

describe("updateNodeConfig leaves the rest of the tree intact", () => {
  // AC-016 - behavior: non-config fields of the target node are preserved.
  it("should preserve the target node's non-config fields if its config is replaced", () => {
    const tree: TreeNode[] = [
      request("r1", { variables: [{ key: "a", value: "1" }] }),
    ];

    const result = updateNodeConfig(tree, "r1", { timeoutMs: 9 });

    const r1 = findNode(result, "r1") as RequestNode;
    expect(r1.kind).toBe("request");
    expect(r1.name).toBe("r1");
    expect(r1.method).toBe("GET");
    expect(r1.url).toBe("https://example.test/r1");
  });
});
