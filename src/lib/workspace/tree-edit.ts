import type { TreeNode } from "@/lib/workspace/model";

export function renameNode(
  nodes: TreeNode[],
  id: string,
  name: string,
): TreeNode[] {
  if (name.trim() === "") {
    return nodes;
  }
  return nodes.map((node) => {
    if (node.id === id) {
      return { ...node, name };
    }
    if (node.kind === "folder") {
      return { ...node, children: renameNode(node.children, id, name) };
    }
    return node;
  });
}

// Recursively re-id a cloned subtree: the top node gets the first `mint()` id
// (spec: the matched node is minted before its children), every descendant gets
// its own fresh id. Names are left untouched here - only the top copy is renamed
// by the caller.
function reassignIds(node: TreeNode, mint: () => string): TreeNode {
  const id = mint();
  if (node.kind !== "folder") {
    return { ...node, id };
  }
  return {
    ...node,
    id,
    children: node.children.map((child) => reassignIds(child, mint)),
  };
}

export function duplicateNode(
  nodes: TreeNode[],
  id: string,
  mint: () => string,
): TreeNode[] {
  let done = false;
  const recurse = (level: TreeNode[]): TreeNode[] =>
    level.flatMap<TreeNode>((node) => {
      if (!done && node.id === id) {
        done = true;
        const copy = reassignIds(structuredClone(node), mint);
        return [node, { ...copy, name: `${node.name} copy` }];
      }
      if (node.kind === "folder") {
        return [{ ...node, children: recurse(node.children) }];
      }
      return [node];
    });
  return recurse(nodes);
}

export function collectRequestIds(node: TreeNode): string[] {
  if (node.kind === "request") {
    return [node.id];
  }
  return node.children.flatMap(collectRequestIds);
}

export function countDescendants(node: TreeNode): number {
  if (node.kind === "request") {
    return 0;
  }
  return node.children.reduce(
    (total, child) => total + 1 + countDescendants(child),
    0,
  );
}
