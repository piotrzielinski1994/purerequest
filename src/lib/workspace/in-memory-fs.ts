import {
  createInMemoryWorkspaceFs as createSharedInMemoryWorkspaceFs,
  type WorkspaceFs,
} from "@pziel/pureui";
import {
  type FileMap,
  WORKSPACE_FILE_RULES,
} from "@/lib/workspace/disk-format";

export function createInMemoryWorkspaceFs(
  workspaces: Record<string, FileMap>,
): WorkspaceFs {
  return createSharedInMemoryWorkspaceFs(workspaces, WORKSPACE_FILE_RULES);
}
