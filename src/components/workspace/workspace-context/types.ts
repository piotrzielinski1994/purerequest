import type {
  MoveTarget,
  PaneDirection,
  SplitOrientation,
  WriteResult,
} from "@pziel/pureui";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { GroupImperativeHandle } from "react-resizable-panels";
import type { HttpClient, HttpRequest, ResponseState } from "@/lib/http/model";
import type { ScriptRunner } from "@/lib/scripts/model";
import type { DraftTab, PanelGroupKey } from "@/lib/settings/settings";
import type { ProcessEnv } from "@/lib/workspace/environment";
import type {
  BodyMode,
  ConfigScope,
  HttpMethod,
  HttpVersion,
  KeyValue,
  RequestNode,
  TreeNode,
} from "@/lib/workspace/model";
import type { EffectiveConfig } from "@/lib/workspace/resolve";
import type { RequestPatch } from "@/lib/workspace/update-request";

export type PanelGroupHandle = GroupImperativeHandle;

import type { LogLine } from "@pziel/pureui";
import type { TokenTarget } from "@/components/workspace/url-token";
import type { BrunoFileMap } from "@/lib/bruno/bruno-to-tree";
import type { BrunoExportWriter } from "@/lib/bruno/writer";
import type { CurlParseResult } from "@/lib/curl/parse-curl";
import type { OpenapiExportWriter } from "@/lib/openapi/writer";
import type { PostmanFileMap } from "@/lib/postman/postman-to-tree";
import type { PostmanExportWriter } from "@/lib/postman/writer";
import type { PanesState } from "@/lib/workspace/pane-state";

// A promoted-on-save "new request" tab: the pristine request plus where it lands
// in the tree when saved.
export type DraftEntry = { request: RequestNode; placement: MoveTarget };

// The shared state/setters/refs/derived bag the provider builds once per render
// and threads into each concern factory. Factories are plain functions (not
// hooks) that close over this - so they run inside the provider's `value` memo
// with the exact same recompute timing the inline closures had. Refs are passed
// as the ref objects (not `.current`) so async paths read live values.
export type WorkspaceInternals = {
  // The content pane this bag is bound to: the tab fields + setters below (openRequestIds,
  // activeRequestId, activeRequestTab/activeResponseTab, editTarget/isEditorActive) read and
  // write THAT pane. `panes`/`setPanes` are the whole pane state, for ops that span panes.
  paneId: string;
  panes: PanesState;
  setPanes: Dispatch<SetStateAction<PanesState>>;
  // State
  tree: TreeNode[];
  setTree: Dispatch<SetStateAction<TreeNode[]>>;
  workspaceName: string;
  envText: string;
  setEnvText: Dispatch<SetStateAction<string>>;
  processEnv: ProcessEnv;
  setProcessEnv: Dispatch<SetStateAction<ProcessEnv>>;
  editTarget: EditTarget;
  setEditTarget: Dispatch<SetStateAction<EditTarget>>;
  isEditorActive: boolean;
  setIsEditorActive: Dispatch<SetStateAction<boolean>>;
  pendingClose: PendingClose;
  setPendingClose: Dispatch<SetStateAction<PendingClose>>;
  pendingDelete: PendingDelete;
  setPendingDelete: Dispatch<SetStateAction<PendingDelete>>;
  isCurlImportOpen: boolean;
  setIsCurlImportOpen: Dispatch<SetStateAction<boolean>>;
  isCodeGenOpen: boolean;
  setIsCodeGenOpen: Dispatch<SetStateAction<boolean>>;
  revealTarget: RevealTarget;
  setRevealTarget: Dispatch<SetStateAction<RevealTarget>>;
  paramsReveal: ParamsReveal;
  setParamsReveal: Dispatch<SetStateAction<ParamsReveal>>;
  renamingNodeId: string | null;
  setRenamingNodeId: Dispatch<SetStateAction<string | null>>;
  consoleLines: string[];
  setConsoleLines: Dispatch<SetStateAction<string[]>>;
  logLines: LogLine[];
  setLogLines: Dispatch<SetStateAction<LogLine[]>>;
  appendLogLine: (raw: string, level?: number) => void;
  requestOverrides: Map<string, RequestOverride>;
  setRequestOverrides: Dispatch<SetStateAction<Map<string, RequestOverride>>>;
  draftRequests: Map<string, DraftEntry>;
  setDraftRequests: Dispatch<SetStateAction<Map<string, DraftEntry>>>;
  responseStates: Map<string, ResponseState>;
  setResponseStates: Dispatch<SetStateAction<Map<string, ResponseState>>>;
  focusUrlNonce: number;
  setFocusUrlNonce: Dispatch<SetStateAction<number>>;
  pendingPanelFocus: PanelFocusTarget;
  setPendingPanelFocus: Dispatch<SetStateAction<PanelFocusTarget>>;
  activeEditor: ActiveEditor | null;
  setActiveEditor: Dispatch<SetStateAction<ActiveEditor | null>>;
  expandedFolderIds: Set<string>;
  setExpandedFolderIds: Dispatch<SetStateAction<Set<string>>>;
  selectedNodeId: string | null;
  setSelectedNodeId: Dispatch<SetStateAction<string | null>>;
  revealRowId: string | null;
  setRevealRowId: Dispatch<SetStateAction<string | null>>;
  selectedIds: Set<string>;
  setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
  selectAnchorId: string | null;
  setSelectAnchorId: Dispatch<SetStateAction<string | null>>;
  openRequestIds: string[];
  setOpenRequestIds: Dispatch<SetStateAction<string[]>>;
  activeRequestId: string | null;
  setActiveRequestId: Dispatch<SetStateAction<string | null>>;
  activeRequestTab: RequestTab;
  setActiveRequestTab: Dispatch<SetStateAction<RequestTab>>;
  activeResponseTab: ResponseTab;
  setActiveResponseTab: Dispatch<SetStateAction<ResponseTab>>;
  // Refs (passed as objects so async closures read live values)
  preSettingsActiveId: RefObject<string | null>;
  revealNonce: RefObject<number>;
  paramsRevealNonce: RefObject<number>;
  nodeCounter: RefObject<number>;
  autoNameIds: RefObject<Map<string, string>>;
  httpClientRef: RefObject<HttpClient>;
  scriptRunnerRef: RefObject<ScriptRunner>;
  brunoWriterRef: RefObject<BrunoExportWriter>;
  postmanWriterRef: RefObject<PostmanExportWriter>;
  openapiWriterRef: RefObject<OpenapiExportWriter>;
  sendGeneration: RefObject<Map<string, number>>;
  inFlightRequestId: RefObject<Map<string, string>>;
  onTabsChangeRef: RefObject<
    | ((openRequestIds: string[], activeRequestId: string | null) => void)
    | undefined
  >;
  onDraftTabsChangeRef: RefObject<((drafts: DraftTab[]) => void) | undefined>;
  onTreeChangeRef: RefObject<
    ((tree: TreeNode[]) => Promise<WriteResult>) | undefined
  >;
  onActiveEnvironmentChangeRef: RefObject<
    ((name: string | null) => void) | undefined
  >;
  onEnvChangeRef: RefObject<((text: string) => void) | undefined>;
  // Derived
  requestsById: Map<string, RequestNode>;
  dirtyRequestIds: Set<string>;
  editorDirty: boolean;
  popupCanSave: boolean;
  isWorkspaceWritable: boolean;
  isLoading: boolean;
  activeScopeId: string | null;
  scopedEnvNames: string[];
  effectiveEnvironment: string | null;
  isSettingsOpen: boolean;
  isSettingsActive: boolean;
};

export type RequestOverride = Partial<
  Pick<
    RequestNode,
    "name" | "url" | "method" | "body" | "params" | "config" | "httpVersion"
  >
>;

// `config`/`body`/`params` are objects, so an override is only "dirty" when it
// differs from the saved value by VALUE (a re-created-but-equal object must clear
// the dot). `name`/`url`/`method` are primitives, compared by `!==`.
export function isOverrideFieldDirty(
  field: keyof RequestOverride,
  overrideValue: unknown,
  baseValue: unknown,
): boolean {
  if (overrideValue === undefined) {
    return false;
  }
  if (field === "config" || field === "body" || field === "params") {
    return JSON.stringify(overrideValue) !== JSON.stringify(baseValue);
  }
  return overrideValue !== baseValue;
}

export function indexRequests(nodes: TreeNode[]): Map<string, RequestNode> {
  const flatten = (node: TreeNode): RequestNode[] =>
    node.kind === "request" ? [node] : node.children.flatMap(flatten);
  return new Map(
    nodes.flatMap(flatten).map((request) => [request.id, request]),
  );
}

export function toggleInSet(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) {
    next.delete(id);
    return next;
  }
  next.add(id);
  return next;
}

export type EditTarget = { kind: "config"; id: string } | null;

// A one-shot request to move keyboard focus into a panel after a visibility
// toggle. Consumed (cleared) by the panel that focuses. A consume-once flag,
// not a nonce+diff, because a panel toggled visible mounts FRESH - a
// just-mounted consumer would see its seen-nonce already equal to the current
// one and skip focusing.
export type PanelFocusTarget = "sidebar" | "console" | "content" | null;

// A "go to source" jump from a token popup: which folder scope + which view to
// open so the value behind the token is editable. `nonce` makes consecutive
// jumps to the SAME target re-fire (the consumer keys its effect on identity).
export type RevealTarget = {
  nonce: number;
  folderId: string;
  view: "vars" | "envs" | "dotenv";
  env?: string;
} | null;

// "Go to source" from a path-param token: which Params sub-tab to open. `nonce`
// re-fires the same jump (the consumer keys its render on identity).
export type ParamsReveal = { nonce: number; subTab: "path" | "query" } | null;

// The root `.env` Settings editor still registers on the active-editor seam under
// a distinct scope so Cmd+S / close-confirm route to it; it is no longer an
// `editTarget` (it lives in Settings, not as an editor tab).
export type EditorScope = { kind: "config"; id: string } | { kind: "env" };

export type ActiveEditor = {
  scope: EditorScope;
  isDirty: boolean;
  // false when the editor content can't be persisted (e.g. invalid JSON); a
  // popup-save must skip it rather than silently save nothing.
  canSave: boolean;
  save: () => void;
  // Pure fold of this editor's current content into a tree (config/request
  // editors). Lets a popup-save persist this editor PLUS request overrides in a
  // single tree write (no stale-tree clobber). Absent for the .env editor, which
  // writes `envText`, not the tree.
  commitToTree?: (tree: TreeNode[]) => TreeNode[];
  // The folder editor's Env tab actions, or null while that tab is not mounted.
  envActions?: () => EnvPanelActions | null;
};

export type EnvPanelActions = {
  add: () => void;
  remove: () => void;
};

export type PendingClose =
  | { kind: "one"; id: string }
  | { kind: "others"; id: string }
  | { kind: "all" }
  | { kind: "editor" }
  | null;

export type PendingDelete = { ids: string[] } | null;

// How a click adjusts the sidebar multi-selection: a plain click replaces it, a
// Cmd/Ctrl click toggles one row, a Shift click selects the range from the
// anchor to the clicked row over the visible (expanded) rows.
export type SelectMode = "replace" | "toggle" | "range";

export type RequestTab =
  | "vars"
  | "auth"
  | "headers"
  | "params"
  | "body"
  | "script"
  | "settings"
  | "raw";
export type ResponseTab = "response" | "headers" | "timing" | "protocols";

export type WorkspaceContextValue = {
  tree: TreeNode[];
  // Whether edits persist to disk (a workspace path is configured). False only
  // when no workspace is set at all - the sidebar then shows a read-only hint
  // instead of a create-your-first-thing prompt.
  isWorkspaceWritable: boolean;
  // True while the workspace is being read from disk (initial load or switch).
  // Sidebar shows skeleton loaders, not the empty hint.
  isLoading: boolean;
  consoleLines: string[];
  clearConsole: () => void;
  appendConsoleLine: (line: string) => void;
  expandedFolderIds: Set<string>;
  selectedNodeId: string | null;
  // The sidebar multi-selection (node ids). Empty until the user Cmd/Shift-clicks
  // (a plain click keeps it in sync with the single `selectedNodeId`).
  selectedIds: Set<string>;
  openRequestIds: string[];
  activeRequestId: string | null;
  activeRequestTab: RequestTab;
  activeResponseTab: ResponseTab;
  requestsById: Map<string, RequestNode>;
  activeRequest: RequestNode | null;
  effectiveConfig: EffectiveConfig | null;
  responseState: (id: string) => ResponseState;
  environmentNames: string[];
  activeEnvironment: string | null;
  setActiveEnvironment: (name: string | null) => void;
  processEnv: Record<string, string>;
  // The workspace-root `.env` base (NOT folded to any request). A folder pane
  // folds this over its own chain to preview its `{{process.env.X}}` tokens.
  rootProcessEnv: Record<string, string>;
  envText: string;
  editTarget: EditTarget;
  isEditorActive: boolean;
  openConfigEditor: (id: string) => void;
  closeEditor: () => void;
  saveNodeConfig: (id: string, config: ConfigScope) => void;
  saveFolder: (id: string, config: ConfigScope, dotenv: string) => void;
  // Folder Settings JSON save: persists config + the whole env-color map together
  // (the doc merges colors into `environments`).
  saveFolderConfigDoc: (
    id: string,
    config: ConfigScope,
    colors: Record<string, string>,
  ) => void;
  // Live (non-draft) write of one env's border color onto a folder; null clears it.
  setFolderEnvColor: (
    folderId: string,
    env: string,
    color: string | null,
  ) => void;
  // The color that recolors the shell --border for the active env + active tab:
  // the active folder editor's folder, else the active request, resolved against
  // the active environment. Null when no active env or no color in scope.
  activeAccentColor: string | null;
  saveRequestNode: (id: string, patch: RequestPatch) => void;
  saveActiveRequest: () => boolean;
  // The Cmd+S entry point: saves the active editor or request, and ALWAYS shows a
  // "Saved" toast - even with nothing to persist (clean state) - so Cmd+S always
  // gives the same confirmation. Real saves toast once via persistTree; this only
  // adds the toast when neither path persisted (so no double toast).
  saveActive: () => void;
  dirtyRequestIds: Set<string>;
  saveEnv: (text: string) => void;
  setTokenValue: (target: TokenTarget, value: string) => void;
  // Jump from a token popup to where its value is editable (nearest-wins scope).
  revealTokenSource: (target: TokenTarget) => void;
  revealTarget: RevealTarget;
  paramsReveal: ParamsReveal;
  registerActiveEditor: (editor: ActiveEditor | null) => void;
  saveActiveEditor: () => boolean;
  addEnvironment: () => void;
  deleteEnvironment: () => void;
  editorDirty: boolean;
  pendingClose: PendingClose;
  popupCanSave: boolean;
  requestCloseRequest: (id: string) => void;
  requestCloseOthers: (id: string) => void;
  requestCloseAll: () => void;
  requestCloseEditor: () => void;
  confirmPendingClose: () => void;
  savePendingClose: () => void;
  cancelPendingClose: () => void;
  isSettingsOpen: boolean;
  isSettingsActive: boolean;
  toggleFolder: (id: string) => void;
  collapseFolder: (id: string) => void;
  expandFolder: (id: string) => void;
  // Collapse every folder (clear the expanded set) / expand every folder in the
  // tree at any depth. Sidebar-wide actions (shortcut + palette + context menu).
  collapseAllFolders: () => void;
  expandAllFolders: () => void;
  selectNode: (id: string) => void;
  focusNode: (id: string) => void;
  // Jump to any node from outside the tree (quick-open): expand its ancestor
  // folders, single-select it, open+activate a request's tab (a folder is just
  // expanded), and ask the sidebar to scroll its row into view.
  revealNode: (id: string) => void;
  // The row the sidebar should scroll into view next (consume-once); cleared by
  // the sidebar after scrolling.
  revealRowId: string | null;
  consumeRevealRow: () => void;
  selectInTree: (id: string, mode: SelectMode) => void;
  clearSelection: () => void;
  setActiveRequest: (id: string) => void;
  reorderRequests: (nextIds: string[]) => void;
  moveNode: (dragId: string, target: MoveTarget) => void;
  moveNodes: (dragIds: string[], target: MoveTarget) => void;
  closeRequest: (id: string) => void;
  closeAllRequests: () => void;
  renamingNodeId: string | null;
  beginRename: (id: string) => void;
  commitRename: (id: string, name: string) => void;
  cancelRename: () => void;
  newFolder: (target?: MoveTarget) => void;
  duplicateNode: (id: string) => void;
  pendingDelete: PendingDelete;
  requestDeleteNode: (id: string) => void;
  confirmPendingDelete: () => void;
  cancelPendingDelete: () => void;
  setRequestBody: (id: string, body: string) => void;
  setRequestBodyMode: (id: string, mode: BodyMode) => void;
  setRequestForm: (id: string, rows: KeyValue[]) => void;
  setRequestGraphqlQuery: (id: string, query: string) => void;
  setRequestGraphqlVariables: (id: string, variables: string) => void;
  setRequestUrl: (id: string, url: string) => void;
  setRequestMethod: (id: string, method: HttpMethod) => void;
  setRequestHttpVersion: (id: string, httpVersion: HttpVersion) => void;
  setRequestPathParams: (id: string, pathParams: KeyValue[]) => void;
  setRequestQueryParams: (id: string, params: KeyValue[]) => void;
  setRequestConfig: (id: string, config: ConfigScope) => void;
  sendRequest: (id: string) => void;
  cancelRequest: (id: string) => void;
  setRequestTab: (tab: RequestTab) => void;
  setResponseTab: (tab: ResponseTab) => void;
  openSettings: () => void;
  closeSettings: () => void;
  newRequest: (target?: MoveTarget) => void;
  resolveActiveWire: () => HttpRequest | null;
  isCodeGenOpen: boolean;
  openCodeGen: () => void;
  closeCodeGen: () => void;
  isCurlImportOpen: boolean;
  openCurlImport: () => void;
  closeCurlImport: () => void;
  importCurl: (text: string) => CurlParseResult;
  importBruno: (files: BrunoFileMap, name: string) => void;
  importPostman: (files: PostmanFileMap, name: string) => void;
  importOpenapi: (text: string, name: string) => void;
  exportBruno: (nodeId?: string) => void;
  exportPostman: (nodeId?: string) => void;
  exportOpenapi: (nodeId?: string) => void;
  focusUrlNonce: number;
  // A pending request to focus a panel after a visibility toggle, and the two
  // ops around it: request a focus (set by the toggle handler), consume it
  // (cleared by the panel that focused).
  pendingPanelFocus: PanelFocusTarget;
  requestPanelFocus: (target: PanelFocusTarget) => void;
  consumePanelFocus: () => void;
  // Imperative resizable-group handles, registered by the component that renders
  // each group so the resize handlers (which live in `main.tsx`) can reach the
  // sidebar's group even though it is rendered by `workspace-layout.tsx`.
  registerPanelGroup: (
    key: PanelGroupKey,
    handle: PanelGroupHandle | null,
  ) => void;
  getPanelGroup: (key: PanelGroupKey) => PanelGroupHandle | null;
  // Content panes (tmux-like splits, shared @pziel/pureui logic). Every tab field and tab action
  // above reads/acts on the FOCUSED pane; paneValue(id) is the same value bound to one pane
  // (what PaneScope provides to that pane's subtree).
  panes: PanesState;
  focusPane: (paneId: string) => void;
  // Splits the focused pane (horizontal = new pane on the right, vertical = below); returns the
  // new pane id.
  splitPane: (orientation: SplitOrientation) => string;
  // Closes the focused pane with its tabs; returns the pane that takes the focus (null = only one).
  closePane: () => string | null;
  // Focuses the neighbour pane in a direction; returns its id, or null when there is none.
  focusPaneInDirection: (direction: PaneDirection) => string | null;
  setPaneSplitRatio: (splitId: string, ratio: number) => void;
  paneValue: (paneId: string) => WorkspaceContextValue;
};
