import { slugify } from "@pziel/pureui";
import { toast } from "sonner";
import type { WorkspaceInternals } from "@/components/workspace/workspace-context/types";
import {
  type BrunoExportRoot,
  treeToBrunoFiles,
} from "@/lib/bruno/tree-to-bruno";
import type {
  CollectionFileMap,
  CollectionWriter,
} from "@/lib/export/collection-writer";
import { log } from "@/lib/logging/log";
import {
  type OpenapiExportRoot,
  treeToOpenapiDoc,
} from "@/lib/openapi/tree-to-openapi";
import {
  type PostmanExportRoot,
  treeToPostmanFiles,
} from "@/lib/postman/tree-to-postman";
import type { TreeNode } from "@/lib/workspace/model";
import { collectRequestIds } from "@/lib/workspace/tree-edit";
import { findNode } from "@/lib/workspace/tree-locate";

export type ExportsApi = {
  exportBruno: (nodeId?: string) => void;
  exportPostman: (nodeId?: string) => void;
  exportOpenapi: (nodeId?: string) => void;
};

export function createExports(internals: WorkspaceInternals): ExportsApi {
  const {
    tree,
    workspaceName,
    brunoWriterRef,
    postmanWriterRef,
    openapiWriterRef,
  } = internals;

  const brunoRootFor = (nodeId: string | undefined): BrunoExportRoot => {
    const node = nodeId !== undefined ? findNode(tree, nodeId) : null;
    if (node && node.kind === "folder") {
      return {
        name: node.name,
        config: node.config,
        ...(node.dotenv !== undefined ? { dotenv: node.dotenv } : {}),
        children: node.children,
      };
    }
    return { name: workspaceName, config: {}, children: tree };
  };

  const postmanRootFor = (nodeId: string | undefined): PostmanExportRoot => {
    const node = nodeId !== undefined ? findNode(tree, nodeId) : null;
    if (node && node.kind === "folder") {
      return { name: node.name, config: node.config, children: node.children };
    }
    return { name: workspaceName, config: {}, children: tree };
  };

  const openapiRootFor = (nodeId: string | undefined): OpenapiExportRoot => {
    const node = nodeId !== undefined ? findNode(tree, nodeId) : null;
    if (node && node.kind === "folder") {
      return { name: node.name, config: node.config, children: node.children };
    }
    return { name: workspaceName, config: {}, children: tree };
  };

  const runExport = (
    kind: string,
    label: string,
    writer: CollectionWriter,
    root: { name: string; children: TreeNode[] },
    files: CollectionFileMap,
  ) => {
    const count = root.children.flatMap(collectRequestIds).length;
    log.info(
      `[export] start kind=${kind} name=${JSON.stringify(root.name)} count=${count}`,
    );
    writer
      .save(files, root.name)
      .then((saved) => {
        if (!saved) {
          log.info(`[export] cancelled kind=${kind}`);
          return;
        }
        log.info(`[export] done kind=${kind} count=${count}`);
        toast(`Exported ${label}`);
      })
      .catch((error) => {
        log.error(`[export] failed kind=${kind} reason=${String(error)}`);
        toast(`Failed to export ${label}`);
      });
  };

  const exportBruno = (nodeId?: string) => {
    const root = brunoRootFor(nodeId);
    runExport(
      "bruno",
      "Bruno collection",
      brunoWriterRef.current,
      root,
      treeToBrunoFiles(root),
    );
  };

  const exportPostman = (nodeId?: string) => {
    const root = postmanRootFor(nodeId);
    runExport(
      "postman",
      "Postman collection",
      postmanWriterRef.current,
      root,
      treeToPostmanFiles(root),
    );
  };

  const exportOpenapi = (nodeId?: string) => {
    const root = openapiRootFor(nodeId);
    const files = {
      [`${slugify(root.name)}.openapi.json`]: JSON.stringify(
        treeToOpenapiDoc(root),
        null,
        2,
      ),
    };
    runExport(
      "openapi",
      "OpenAPI document",
      openapiWriterRef.current,
      root,
      files,
    );
  };

  return { exportBruno, exportPostman, exportOpenapi };
}
