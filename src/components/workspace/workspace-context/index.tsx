import {
  focusedPane,
  focusPane as focusPaneIn,
  type PaneDirection,
  paneCount,
  paneIds,
  paneInDirection,
  removePane,
  type SplitOrientation,
  setSplitRatio,
  singlePane,
  splitPane as splitPaneIn,
  updatePane,
} from "@pziel/pureui";
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SETTINGS_TAB_ID } from "@/components/workspace/pane-tabs";
import { createConfigSaves } from "@/components/workspace/workspace-context/config-saves";
import { createEditors } from "@/components/workspace/workspace-context/editors";
import { createExports } from "@/components/workspace/workspace-context/exports";
import { createImports } from "@/components/workspace/workspace-context/imports";
import { createPersist } from "@/components/workspace/workspace-context/persist";
import { createRequestEdits } from "@/components/workspace/workspace-context/request-edits";
import { createSelection } from "@/components/workspace/workspace-context/selection";
import { createSend } from "@/components/workspace/workspace-context/send";
import { createTabs } from "@/components/workspace/workspace-context/tabs";
import { createTokens } from "@/components/workspace/workspace-context/tokens";
import { createTreeCrud } from "@/components/workspace/workspace-context/tree-crud";
import {
  type ActiveEditor,
  type EditTarget,
  indexRequests,
  isOverrideFieldDirty,
  type PanelFocusTarget,
  type PanelGroupHandle,
  type ParamsReveal,
  type PendingClose,
  type PendingDelete,
  type RequestOverride,
  type RequestTab,
  type ResponseTab,
  type RevealTarget,
  type WorkspaceContextValue,
  type WorkspaceInternals,
} from "@/components/workspace/workspace-context/types";
import {
  type BrunoExportWriter,
  createNoopBrunoWriter,
} from "@/lib/bruno/writer";
import { createFakeHttpClient } from "@/lib/http/fake-client";
import type { HttpClient, ResponseState } from "@/lib/http/model";
import { log } from "@/lib/logging/log";
import { createNoopLogStream, type LogStream } from "@/lib/logging/log-stream";
import {
  createNoopOpenapiWriter,
  type OpenapiExportWriter,
} from "@/lib/openapi/writer";
import {
  createNoopPostmanWriter,
  type PostmanExportWriter,
} from "@/lib/postman/writer";
import { createFakeScriptRunner } from "@/lib/scripts/fake-runner";
import type { ScriptRunner } from "@/lib/scripts/model";
import type { DraftTab, PanelGroupKey } from "@/lib/settings/settings";
import { parseDotenv } from "@/lib/workspace/environment";
import type { WriteResult } from "@/lib/workspace/fs";
import type { LogLine } from "@/lib/workspace/log-line";
import { parseLogLine } from "@/lib/workspace/log-line";
import type { RequestNode, TreeNode } from "@/lib/workspace/model";
import type { MoveTarget } from "@/lib/workspace/move";
import {
  DEFAULT_PANE_STATE,
  type PanesState,
  setPaneTab,
} from "@/lib/workspace/pane-state";
import {
  accentColorFor,
  environmentNamesForScope,
  resolveConfig,
  resolveProcessEnv,
} from "@/lib/workspace/resolve";
import { findNode } from "@/lib/workspace/tree-locate";

export type {
  ActiveEditor,
  EditorScope,
  EditTarget,
  ParamsReveal,
  PendingClose,
  PendingDelete,
  RequestTab,
  ResponseTab,
  RevealTarget,
  SelectMode,
  WorkspaceContextValue,
} from "@/components/workspace/workspace-context/types";

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

type LogLinesContextValue = {
  logLines: LogLine[];
  appendLogLine: (raw: string, level?: number) => void;
  clearLogLines: () => void;
};

const LogLinesContext = createContext<LogLinesContextValue | null>(null);

type WorkspaceProviderProps = {
  children: ReactNode;
  tree?: TreeNode[];
  consoleLines?: string[];
  initialLogLines?: string[];
  isLoading?: boolean;
  initialExpandedIds?: string[];
  initialActiveRequestId?: string;
  initialOpenRequestIds?: string[];
  onTabsChange?: (
    openRequestIds: string[],
    activeRequestId: string | null,
  ) => void;
  // Restored unsaved "new request" draft tabs + a callback to persist changes to
  // them (both live in app settings, not the workspace on disk).
  initialDraftTabs?: DraftTab[];
  onDraftTabsChange?: (drafts: DraftTab[]) => void;
  // Persisted content pane layout (validated by mergePanes); absent -> one pane holding the
  // restored open-tab ids. onPanesChange persists every change (unpersistable tab ids dropped).
  initialPanes?: PanesState;
  onPanesChange?: (panes: PanesState) => void;
  onTreeChange?: (tree: TreeNode[]) => Promise<WriteResult>;
  httpClient?: HttpClient;
  scriptRunner?: ScriptRunner;
  brunoWriter?: BrunoExportWriter;
  postmanWriter?: PostmanExportWriter;
  openapiWriter?: OpenapiExportWriter;
  workspaceName?: string;
  activeEnvironment?: string;
  processEnv?: Record<string, string>;
  envText?: string;
  onActiveEnvironmentChange?: (name: string | null) => void;
  onEnvChange?: (text: string) => void;
  logStream?: LogStream;
};

// A freshly-created (promoted) node carries a synthetic in-session id (`new-<n>`) that is replaced
// by a path-based id on the next disk reload, so it can't match a persisted open-tab id - drop it.
// EXCEPT an id that is still a draft: drafts are restored from settings by that same id. The
// Settings tab reopens fresh each launch.
function isPersistableTab(
  id: string,
  draftRequests: ReadonlyMap<string, unknown>,
): boolean {
  return (
    id !== SETTINGS_TAB_ID && (!id.startsWith("new-") || draftRequests.has(id))
  );
}

// Keeps only the tabs `keep` accepts in every pane. A lost active tab falls back to the pane's
// first tab when `fallbackActive`, else to none. With `fallbackActive` an emptied pane is removed
// too (restore), unless it is the only one.
function keepTabs(
  state: PanesState,
  keep: (id: string) => boolean,
  fallbackActive: boolean,
): PanesState {
  const kept = paneIds(state.layout).reduce(
    (current, id) =>
      updatePane(current, id, (pane) => {
        const tabIds = pane.tabIds.filter(keep);
        const activeTabId =
          pane.activeTabId !== null && tabIds.includes(pane.activeTabId)
            ? pane.activeTabId
            : fallbackActive
              ? (tabIds[0] ?? null)
              : null;
        return { ...pane, tabIds, activeTabId };
      }),
    state,
  );
  if (!fallbackActive) {
    return kept;
  }
  return paneIds(kept.layout).reduce(
    (current, id) =>
      current.panes[id]?.tabIds.length === 0 && paneCount(current) > 1
        ? removePane(current, id)
        : current,
    kept,
  );
}

export function WorkspaceProvider({
  children,
  tree: initialTree = [],
  consoleLines: initialConsoleLines = [],
  initialLogLines = [],
  isLoading = false,
  initialExpandedIds = [],
  initialActiveRequestId,
  initialOpenRequestIds,
  initialDraftTabs,
  initialPanes,
  onTabsChange,
  onDraftTabsChange,
  onPanesChange,
  onTreeChange,
  httpClient,
  scriptRunner,
  brunoWriter,
  postmanWriter,
  openapiWriter,
  workspaceName = "Workspace",
  activeEnvironment: initialActiveEnvironment,
  processEnv: initialProcessEnv = {},
  envText: initialEnvText = "",
  onActiveEnvironmentChange,
  onEnvChange,
  logStream,
}: WorkspaceProviderProps) {
  const [tree, setTree] = useState<TreeNode[]>(initialTree);
  const [logLines, setLogLines] = useState<LogLine[]>(() =>
    initialLogLines.map((raw) => parseLogLine(raw)),
  );
  const [activeEnvironment, setActiveEnvironmentState] = useState<
    string | null
  >(initialActiveEnvironment ?? null);
  const [envText, setEnvText] = useState(initialEnvText);
  const [processEnv, setProcessEnv] = useState(() =>
    Object.keys(initialProcessEnv).length > 0
      ? initialProcessEnv
      : parseDotenv(initialEnvText),
  );
  // The open folder config editor. `isActive` = whether it is the focused view, mirroring the
  // Settings open-vs-active split: activating a request/settings tab deactivates the editor but
  // KEEPS its tab open (tabs never self-close); only an explicit close clears `target`. It
  // belongs to the pane that was focused when it opened (`paneId`); only that pane shows it.
  const [editor, setEditor] = useState<{
    target: EditTarget;
    isActive: boolean;
    paneId: string | null;
  }>({ target: null, isActive: false, paneId: null });
  const [pendingClose, setPendingClose] = useState<PendingClose>(null);
  // The pane whose tab(s) the pending close-confirm closes.
  const [pendingClosePaneId, setPendingClosePaneId] = useState<string | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [isCurlImportOpen, setIsCurlImportOpen] = useState(false);
  const [isCodeGenOpen, setIsCodeGenOpen] = useState(false);
  const [revealTarget, setRevealTarget] = useState<RevealTarget>(null);
  // The tab that was active right before Settings was opened, so Esc
  // (close-settings) can return to it rather than an arbitrary neighbour.
  const preSettingsActiveId = useRef<string | null>(null);
  const revealNonce = useRef(0);
  // "Go to source" from a `:name` path token opens the Params tab's Path sub-tab;
  // the nonce re-fires the same jump (consumer keys its render on identity).
  const [paramsReveal, setParamsReveal] = useState<ParamsReveal>(null);
  const paramsRevealNonce = useRef(0);
  const [renamingNodeId, setRenamingNodeId] = useState<string | null>(null);
  const [consoleLines, setConsoleLines] =
    useState<string[]>(initialConsoleLines);
  const [requestOverrides, setRequestOverrides] = useState<
    Map<string, RequestOverride>
  >(() => new Map());
  // Session-only "new request" tabs: a fresh request lives here (NOT in the tree,
  // NOT on disk, NOT in the sidebar) as just an open tab until it is edited AND
  // saved - only then is it promoted into the tree and written to disk. Each draft
  // remembers where it should land on promotion. Clicking "+" must never write an
  // empty request to disk; that only happens on an explicit save of an edited draft.
  const [draftRequests, setDraftRequests] = useState<
    Map<string, { request: RequestNode; placement: MoveTarget }>
  >(
    () =>
      new Map(
        (initialDraftTabs ?? []).map((draft) => [
          draft.id,
          { request: draft.request, placement: draft.placement },
        ]),
      ),
  );
  const [responseStates, setResponseStates] = useState<
    Map<string, ResponseState>
  >(() => new Map());
  const nodeCounter = useRef(0);
  // Ids of freshly-created requests whose name auto-tracks the URL until named
  // (manual rename) or saved, mapped to the per-request fallback name (its
  // unique "untitled") used when the URL derives no path.
  const autoNameIds = useRef<Map<string, string>>(new Map());
  const [focusUrlNonce, setFocusUrlNonce] = useState(0);
  const [pendingPanelFocus, setPendingPanelFocus] =
    useState<PanelFocusTarget>(null);
  const requestPanelFocus = useCallback(
    (target: PanelFocusTarget) => setPendingPanelFocus(target),
    [],
  );
  const consumePanelFocus = useCallback(() => setPendingPanelFocus(null), []);
  // Ref (not state): registering a group handle must not re-render, and the
  // resize handlers read it on demand at keypress time.
  const panelGroups = useRef<Map<PanelGroupKey, PanelGroupHandle>>(new Map());
  const registerPanelGroup = useCallback(
    (key: PanelGroupKey, handle: PanelGroupHandle | null) => {
      if (handle) {
        panelGroups.current.set(key, handle);
        return;
      }
      panelGroups.current.delete(key);
    },
    [],
  );
  const getPanelGroup = useCallback(
    (key: PanelGroupKey) => panelGroups.current.get(key) ?? null,
    [],
  );
  const [revealRowId, setRevealRowId] = useState<string | null>(null);
  const consumeRevealRow = useCallback(() => setRevealRowId(null), []);
  const [activeEditor, setActiveEditor] = useState<ActiveEditor | null>(null);
  const registerActiveEditor = useCallback(
    (editor: ActiveEditor | null) => setActiveEditor(editor),
    [],
  );
  const httpClientRef = useRef<HttpClient>(
    httpClient ?? createFakeHttpClient(),
  );
  useEffect(() => {
    if (httpClient) {
      httpClientRef.current = httpClient;
    }
  }, [httpClient]);
  const scriptRunnerRef = useRef<ScriptRunner>(
    scriptRunner ?? createFakeScriptRunner(),
  );
  useEffect(() => {
    if (scriptRunner) {
      scriptRunnerRef.current = scriptRunner;
    }
  }, [scriptRunner]);
  const brunoWriterRef = useRef<BrunoExportWriter>(
    brunoWriter ?? createNoopBrunoWriter(),
  );
  useEffect(() => {
    if (brunoWriter) {
      brunoWriterRef.current = brunoWriter;
    }
  }, [brunoWriter]);
  const postmanWriterRef = useRef<PostmanExportWriter>(
    postmanWriter ?? createNoopPostmanWriter(),
  );
  useEffect(() => {
    if (postmanWriter) {
      postmanWriterRef.current = postmanWriter;
    }
  }, [postmanWriter]);
  const openapiWriterRef = useRef<OpenapiExportWriter>(
    openapiWriter ?? createNoopOpenapiWriter(),
  );
  useEffect(() => {
    if (openapiWriter) {
      openapiWriterRef.current = openapiWriter;
    }
  }, [openapiWriter]);
  // Per-request send generation: bumped on each send so a stale result (one
  // resolving after a cancel + re-send) can be ignored. The in-flight wire id
  // lets a Stop cancel exactly the send it belongs to.
  const sendGeneration = useRef<Map<string, number>>(new Map());
  const inFlightRequestId = useRef<Map<string, string>>(new Map());

  const requestsById = useMemo(() => {
    const byId = indexRequests(tree);
    // Session drafts resolve like on-disk requests for the open tab / panes.
    draftRequests.forEach(({ request }, id) => {
      byId.set(id, request);
    });
    requestOverrides.forEach((override, id) => {
      const base = byId.get(id);
      if (base) {
        byId.set(id, { ...base, ...override });
      }
    });
    return byId;
  }, [tree, draftRequests, requestOverrides]);

  const dirtyRequestIds = useMemo(() => {
    const treeRequests = indexRequests(tree);
    const dirty = new Set<string>();
    requestOverrides.forEach((override, id) => {
      // A draft compares against its own pristine request; an on-disk request
      // against its tree node.
      const base = draftRequests.get(id)?.request ?? treeRequests.get(id);
      if (!base) {
        return;
      }
      const isDirty = (Object.keys(override) as (keyof RequestOverride)[]).some(
        (field) => isOverrideFieldDirty(field, override[field], base[field]),
      );
      if (isDirty) {
        dirty.add(id);
      }
    });
    // A mounted, dirty request-config editor makes its request dirty too.
    if (
      activeEditor?.isDirty &&
      activeEditor.scope.kind === "config" &&
      requestsById.has(activeEditor.scope.id)
    ) {
      dirty.add(activeEditor.scope.id);
    }
    return dirty;
  }, [tree, draftRequests, requestOverrides, activeEditor, requestsById]);

  // The active editor (folder config pane / .env) is dirty AND not just a
  // request-config editor already reflected in dirtyRequestIds.
  const editorDirty = activeEditor?.isDirty ?? false;

  // A popup "Save" can persist only when there is no active editor blocking it
  // with unsaveable (e.g. invalid-JSON) content. No editor mounted -> saving the
  // request override is always fine.
  const popupCanSave = activeEditor === null || activeEditor.canSave;

  const restoredOpenIds = useMemo(() => {
    const known = indexRequests(tree);
    const draftIds = new Set((initialDraftTabs ?? []).map((draft) => draft.id));
    // Restore a persisted open tab if it is either an on-disk request OR a
    // restored draft (drafts live in settings, not the tree).
    const restored = (initialOpenRequestIds ?? []).filter(
      (id) => known.has(id) || draftIds.has(id),
    );
    if (restored.length > 0) {
      return restored;
    }
    return initialActiveRequestId ? [initialActiveRequestId] : [];
  }, [tree, initialOpenRequestIds, initialActiveRequestId, initialDraftTabs]);

  const [expandedFolderIds, setExpandedFolderIds] = useState(
    () => new Set(initialExpandedIds),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialActiveRequestId ?? restoredOpenIds[0] ?? null,
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const initial = initialActiveRequestId ?? restoredOpenIds[0] ?? null;
    return new Set(initial !== null ? [initial] : []);
  });
  // The shift-click anchor: the row a range extends from. Set by a replace/toggle
  // click, reused by a following range click.
  const [selectAnchorId, setSelectAnchorId] = useState<string | null>(null);
  const [panes, setPanes] = useState<PanesState>(() => {
    if (initialPanes) {
      const known = indexRequests(tree);
      const draftIds = new Set(
        (initialDraftTabs ?? []).map((draft) => draft.id),
      );
      return keepTabs(
        initialPanes,
        (id) => known.has(id) || draftIds.has(id),
        true,
      );
    }
    return singlePane(
      restoredOpenIds,
      initialActiveRequestId ?? restoredOpenIds[0] ?? null,
      DEFAULT_PANE_STATE,
    );
  });
  // The legacy single-pane fields mirror the FOCUSED pane (persistence + the factories' bag).
  const { tabIds: focusedOpenIds, activeTabId: focusedActiveId } =
    focusedPane(panes);

  const onTabsChangeRef = useRef(onTabsChange);
  useEffect(() => {
    onTabsChangeRef.current = onTabsChange;
  }, [onTabsChange]);
  const onDraftTabsChangeRef = useRef(onDraftTabsChange);
  useEffect(() => {
    onDraftTabsChangeRef.current = onDraftTabsChange;
  }, [onDraftTabsChange]);
  const onTreeChangeRef = useRef(onTreeChange);
  useEffect(() => {
    onTreeChangeRef.current = onTreeChange;
  }, [onTreeChange]);
  const onActiveEnvironmentChangeRef = useRef(onActiveEnvironmentChange);
  useEffect(() => {
    onActiveEnvironmentChangeRef.current = onActiveEnvironmentChange;
  }, [onActiveEnvironmentChange]);
  const onEnvChangeRef = useRef(onEnvChange);
  useEffect(() => {
    onEnvChangeRef.current = onEnvChange;
  }, [onEnvChange]);

  const appendLogLine = useCallback(
    (raw: string, level?: number) =>
      setLogLines((current) => [...current, parseLogLine(raw, level)]),
    [],
  );
  const clearLogLines = useCallback(() => setLogLines([]), []);
  const pendingInitialLogLines = useRef(initialLogLines);
  const appendStreamLine = useCallback(
    (raw: string, level?: number) => {
      const echoIndex = pendingInitialLogLines.current.findIndex((line) =>
        raw.endsWith(line),
      );
      if (echoIndex >= 0) {
        pendingInitialLogLines.current = pendingInitialLogLines.current.filter(
          (_, index) => index !== echoIndex,
        );
        return;
      }
      appendLogLine(raw, level);
    },
    [appendLogLine],
  );

  useEffect(() => {
    const stream = logStream ?? createNoopLogStream();
    let disposed = false;
    let unsubscribe: (() => void) | null = null;
    stream.subscribe(appendStreamLine).then((fn) => {
      if (disposed) {
        fn();
        return;
      }
      unsubscribe = fn;
    });
    return () => {
      disposed = true;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [logStream, appendStreamLine]);

  const isFirstTabsRender = useRef(true);
  useEffect(() => {
    if (isFirstTabsRender.current) {
      isFirstTabsRender.current = false;
      return;
    }
    // The legacy open-tab fields mirror the focused pane.
    const persistableIds = focusedOpenIds.filter((id) =>
      isPersistableTab(id, draftRequests),
    );
    onTabsChangeRef.current?.(
      persistableIds,
      focusedActiveId !== null && persistableIds.includes(focusedActiveId)
        ? focusedActiveId
        : null,
    );
  }, [focusedOpenIds, focusedActiveId, draftRequests]);

  // Persist the pane layout (splits + per-pane tabs) with the same unpersistable ids dropped.
  // Skips the first render like the open tabs above.
  const onPanesChangeRef = useRef(onPanesChange);
  useEffect(() => {
    onPanesChangeRef.current = onPanesChange;
  }, [onPanesChange]);
  const isFirstPanesRender = useRef(true);
  useEffect(() => {
    if (isFirstPanesRender.current) {
      isFirstPanesRender.current = false;
      return;
    }
    onPanesChangeRef.current?.(
      keepTabs(panes, (id) => isPersistableTab(id, draftRequests), false),
    );
  }, [panes, draftRequests]);

  // An editor whose pane was closed is gone with it.
  useEffect(() => {
    if (editor.paneId !== null && !panes.panes[editor.paneId]) {
      setEditor({ target: null, isActive: false, paneId: null });
    }
  }, [editor.paneId, panes]);

  // Persist draft tabs to app settings whenever they change, so an unsaved "new
  // request" survives an app restart. Skip the first render (it would just write
  // the restored value straight back).
  const isFirstDraftsRender = useRef(true);
  useEffect(() => {
    if (isFirstDraftsRender.current) {
      isFirstDraftsRender.current = false;
      return;
    }
    // Persist the draft with its live edits FOLDED IN: a draft's unsaved edits live
    // in requestOverrides, so the pristine draft.request alone would restore a
    // blank request (URL/method/body lost). Merge the override so a restart keeps
    // exactly what is on screen.
    onDraftTabsChangeRef.current?.(
      [...draftRequests.entries()].map(([id, { request, placement }]) => ({
        id,
        request: { ...request, ...(requestOverrides.get(id) ?? {}) },
        placement,
      })),
    );
  }, [draftRequests, requestOverrides]);

  const isWorkspaceWritable = onTreeChange !== undefined;

  const value = useMemo<WorkspaceContextValue>(() => {
    const paneApi = {
      panes,
      focusPane: (paneId: string) => {
        if (panes.focusedPaneId !== paneId) {
          log.debug(`[layout] focus pane id=${paneId}`);
        }
        setPanes((current) => focusPaneIn(current, paneId));
      },
      splitPane: (orientation: SplitOrientation) => {
        const paneId = crypto.randomUUID();
        log.info(`[layout] split pane orientation=${orientation}`);
        setPanes((current) =>
          splitPaneIn(current, current.focusedPaneId, orientation, {
            paneId,
            splitId: crypto.randomUUID(),
          }),
        );
        return paneId;
      },
      // Closing a pane is a close-all of its tabs (closing the last tab removes the pane), so
      // dirty tabs open nowhere else ask first; while that confirm is pending the focus stays.
      closePane: () => {
        if (paneCount(panes) < 2) {
          return null;
        }
        log.info("[layout] close pane");
        const closing = focusedPane(panes);
        const elsewhere = new Set(
          paneIds(panes.layout)
            .filter((id) => id !== closing.id)
            .flatMap((id) => panes.panes[id]?.tabIds ?? []),
        );
        const needsConfirm = closing.tabIds.some(
          (id) => dirtyRequestIds.has(id) && !elsewhere.has(id),
        );
        top.requestCloseAll();
        return needsConfirm
          ? null
          : removePane(panes, closing.id).focusedPaneId;
      },
      focusPaneInDirection: (direction: PaneDirection) => {
        const target = paneInDirection(panes, panes.focusedPaneId, direction);
        if (target !== null) {
          log.info(`[layout] focus pane direction=${direction}`);
          setPanes((current) => focusPaneIn(current, target));
        }
        return target;
      },
      setPaneSplitRatio: (splitId: string, ratio: number) => {
        log.debug(`[layout] pane ratio split_id=${splitId} ratio=${ratio}`);
        setPanes((current) => setSplitRatio(current, splitId, ratio));
      },
      paneValue: (paneId: string): WorkspaceContextValue =>
        paneId === panes.focusedPaneId ? top : forPane(paneId),
    };

    // The context value bound to ONE pane: its tab fields, the tab/editor setters handed to the
    // factories and every action built on them read/write that pane. The provider exposes the
    // focused pane's value; PaneScope provides paneValue(id) to each pane's subtree.
    const forPane = (paneId: string): WorkspaceContextValue => {
      const pane = panes.panes[paneId] ?? focusedPane(panes);
      const boundPaneId = pane.id;
      const openRequestIds = pane.tabIds;
      const activeRequestId = pane.activeTabId;
      const { requestTab: activeRequestTab, responseTab: activeResponseTab } =
        pane.state;
      const ownsEditor = editor.paneId === boundPaneId;
      const editTarget = ownsEditor ? editor.target : null;
      const isEditorActive = ownsEditor && editor.isActive;
      // Settings is a real tab: it lives in `openRequestIds` under a synthetic id, so
      // it drags/reorders/closes like any request. "open" = present in the list,
      // "active" = the active tab AND no editor is active (the editor takes content
      // precedence even when the settings id is still the active tab id).
      const isSettingsOpen = openRequestIds.includes(SETTINGS_TAB_ID);
      const isSettingsActive =
        !isEditorActive && activeRequestId === SETTINGS_TAB_ID;
      // The node whose env scope drives the border + the sidebar env list: the open
      // folder config editor's folder while it's the active editor, else the active
      // request, else null (Settings/no focus).
      const activeScopeId =
        isEditorActive &&
        editTarget?.kind === "config" &&
        findNode(tree, editTarget.id)?.kind === "folder"
          ? editTarget.id
          : !isEditorActive && !isSettingsActive && activeRequestId !== null
            ? activeRequestId
            : null;
      // Env names in scope for the focused node (combobox options).
      const scopedEnvNames = environmentNamesForScope(tree, activeScopeId);
      // Clamp the active env to the focused node's scope: if its chain doesn't define
      // the selected env (switched to a folder with different/no envs), it reads as No
      // Environment so the border clears and the combobox shows no stale selection.
      // The raw selection is kept, so returning to a tab that defines it surfaces it
      // again (sticky), with no setState cascade.
      const effectiveEnvironment =
        activeEnvironment !== null && scopedEnvNames.includes(activeEnvironment)
          ? activeEnvironment
          : null;

      // Adapters with the old single-pane setter signatures (value or updater), bound to this pane.
      const setOpenRequestIds: Dispatch<SetStateAction<string[]>> = (next) =>
        setPanes((current) =>
          updatePane(current, boundPaneId, (target) => {
            const tabIds =
              typeof next === "function" ? next(target.tabIds) : next;
            return tabIds === target.tabIds ? target : { ...target, tabIds };
          }),
        );
      const setActiveRequestId: Dispatch<SetStateAction<string | null>> = (
        next,
      ) =>
        setPanes((current) =>
          updatePane(current, boundPaneId, (target) => {
            const activeTabId =
              typeof next === "function" ? next(target.activeTabId) : next;
            return activeTabId === target.activeTabId
              ? target
              : { ...target, activeTabId };
          }),
        );
      const setActiveRequestTab: Dispatch<SetStateAction<RequestTab>> = (
        next,
      ) =>
        setPanes((current) => {
          const tab =
            typeof next === "function"
              ? next(
                  current.panes[boundPaneId]?.state.requestTab ??
                    DEFAULT_PANE_STATE.requestTab,
                )
              : next;
          return setPaneTab(current, boundPaneId, "requestTab", tab);
        });
      const setActiveResponseTab: Dispatch<SetStateAction<ResponseTab>> = (
        next,
      ) =>
        setPanes((current) => {
          const tab =
            typeof next === "function"
              ? next(
                  current.panes[boundPaneId]?.state.responseTab ??
                    DEFAULT_PANE_STATE.responseTab,
                )
              : next;
          return setPaneTab(current, boundPaneId, "responseTab", tab);
        });
      // Opening an editor moves it into this pane; clearing/deactivating from this pane only
      // touches the editor when this pane owns it.
      const setEditTarget: Dispatch<SetStateAction<EditTarget>> = (next) =>
        setEditor((current) => {
          const here = current.paneId === boundPaneId;
          const target =
            typeof next === "function"
              ? next(here ? current.target : null)
              : next;
          if (target !== null) {
            return here && target === current.target
              ? current
              : { ...current, target, paneId: boundPaneId };
          }
          return here && current.target !== null
            ? { ...current, target: null }
            : current;
        });
      const setIsEditorActive: Dispatch<SetStateAction<boolean>> = (next) =>
        setEditor((current) => {
          const here = current.paneId === boundPaneId;
          const isActive =
            typeof next === "function" ? next(here && current.isActive) : next;
          if (!here) {
            return isActive
              ? { ...current, isActive, paneId: boundPaneId }
              : current;
          }
          return isActive === current.isActive
            ? current
            : { ...current, isActive };
        });
      const setPendingCloseHere: Dispatch<SetStateAction<PendingClose>> = (
        next,
      ) => {
        setPendingClose(next);
        setPendingClosePaneId(boundPaneId);
      };
      // A close-confirm raised in another pane resolves in THAT pane.
      const pendingOwner =
        pendingClosePaneId !== null &&
        pendingClosePaneId !== boundPaneId &&
        panes.panes[pendingClosePaneId]
          ? pendingClosePaneId
          : null;

      // The shared bag threaded into each concern factory. Built fresh per memo run
      // (same cadence as the inline closures had), so recompute timing is unchanged.
      const internals: WorkspaceInternals = {
        paneId: boundPaneId,
        panes,
        setPanes,
        tree,
        setTree,
        envText,
        setEnvText,
        processEnv,
        setProcessEnv,
        editTarget,
        setEditTarget,
        isEditorActive,
        setIsEditorActive,
        pendingClose,
        setPendingClose: setPendingCloseHere,
        pendingDelete,
        setPendingDelete,
        isCurlImportOpen,
        setIsCurlImportOpen,
        isCodeGenOpen,
        setIsCodeGenOpen,
        revealTarget,
        setRevealTarget,
        paramsReveal,
        setParamsReveal,
        renamingNodeId,
        setRenamingNodeId,
        consoleLines,
        setConsoleLines,
        logLines,
        setLogLines,
        appendLogLine,
        requestOverrides,
        setRequestOverrides,
        draftRequests,
        setDraftRequests,
        responseStates,
        setResponseStates,
        focusUrlNonce,
        setFocusUrlNonce,
        pendingPanelFocus,
        setPendingPanelFocus,
        activeEditor,
        setActiveEditor,
        expandedFolderIds,
        setExpandedFolderIds,
        selectedNodeId,
        setSelectedNodeId,
        revealRowId,
        setRevealRowId,
        selectedIds,
        setSelectedIds,
        selectAnchorId,
        setSelectAnchorId,
        openRequestIds,
        setOpenRequestIds,
        activeRequestId,
        setActiveRequestId,
        activeRequestTab,
        setActiveRequestTab,
        activeResponseTab,
        setActiveResponseTab,
        preSettingsActiveId,
        revealNonce,
        paramsRevealNonce,
        nodeCounter,
        autoNameIds,
        httpClientRef,
        scriptRunnerRef,
        brunoWriterRef,
        postmanWriterRef,
        openapiWriterRef,
        workspaceName,
        sendGeneration,
        inFlightRequestId,
        onTabsChangeRef,
        onDraftTabsChangeRef,
        onTreeChangeRef,
        onActiveEnvironmentChangeRef,
        onEnvChangeRef,
        requestsById,
        dirtyRequestIds,
        editorDirty,
        popupCanSave,
        isWorkspaceWritable,
        isLoading,
        activeScopeId,
        scopedEnvNames,
        effectiveEnvironment,
        isSettingsOpen,
        isSettingsActive,
      };

      const { persistTree, saveEnv } = createPersist(internals);
      const {
        selectSingle,
        focusNode,
        selectNode,
        revealNode,
        selectInTree,
        clearSelection,
        toggleFolder,
        collapseFolder,
        expandFolder,
        collapseAllFolders,
        expandAllFolders,
      } = createSelection(internals);
      const {
        closeRequest,
        closeRequestEverywhere,
        closeAllRequests,
        closeOthers,
        reorderRequests,
        setActiveRequest,
        requestCloseRequest,
        requestCloseOthers,
        requestCloseAll,
        openSettings,
        closeSettings,
      } = createTabs(internals);

      const {
        setRequestBody,
        setRequestBodyMode,
        setRequestForm,
        setRequestGraphqlQuery,
        setRequestGraphqlVariables,
        setRequestUrl,
        setRequestMethod,
        setRequestHttpVersion,
        setRequestPathParams,
        setRequestQueryParams,
        setRequestConfig,
        saveActiveRequest,
        saveRequestNode,
        saveActive,
      } = createRequestEdits(internals, persistTree);

      const {
        createRequestNode,
        newRequest,
        newFolder,
        duplicateNode,
        beginRename,
        commitRename,
        cancelRename,
        requestDeleteNode,
        confirmPendingDelete,
        cancelPendingDelete,
        moveNode,
        moveNodes,
      } = createTreeCrud(internals, {
        persistTree,
        selectSingle,
        closeRequest: closeRequestEverywhere,
      });
      const {
        sendRequest,
        cancelRequest,
        resolveActiveWire,
        openCodeGen,
        closeCodeGen,
      } = createSend(internals, { persistTree, saveEnv });

      const {
        importCurl,
        importBruno,
        importPostman,
        importOpenapi,
        openCurlImport,
        closeCurlImport,
      } = createImports(internals, {
        persistTree,
        saveEnv,
        createRequestNode,
        selectSingle,
      });

      const { exportBruno, exportPostman, exportOpenapi } =
        createExports(internals);

      const {
        saveNodeConfig,
        saveFolder,
        saveFolderConfigDoc,
        setFolderEnvColor,
      } = createConfigSaves(internals, persistTree);

      const {
        openConfigEditor,
        requestCloseEditor,
        saveActiveEditor,
        confirmPendingClose,
        savePendingClose,
        cancelPendingClose,
      } = createEditors(internals, {
        persistTree,
        closeRequest,
        closeAllRequests,
        closeOthers,
      });

      const { setTokenValue, revealTokenSource } = createTokens(internals, {
        persistTree,
        saveEnv,
        saveNodeConfig,
        setRequestPathParams,
      });

      return {
        tree,
        isWorkspaceWritable,
        isLoading,
        consoleLines,
        clearConsole: () => setConsoleLines([]),
        appendConsoleLine: (line: string) =>
          setConsoleLines((prev) => [...prev, line]),
        expandedFolderIds,
        selectedNodeId,
        openRequestIds,
        activeRequestId,
        activeRequestTab,
        activeResponseTab,
        requestsById,
        activeRequest:
          activeRequestId !== null
            ? (requestsById.get(activeRequestId) ?? null)
            : null,
        effectiveConfig:
          activeRequestId !== null
            ? resolveConfig(tree, activeRequestId, {
                environment: effectiveEnvironment ?? undefined,
              })
            : null,
        responseState: (id: string) =>
          responseStates.get(id) ?? { status: "idle" },
        // The shell border tracks the active env resolved against the focused node:
        // the open folder editor's folder while editing, else the active request.
        activeAccentColor: accentColorFor(
          tree,
          activeScopeId,
          effectiveEnvironment,
        ),
        // Env combobox options are scoped to the focused node's chain (a folder with
        // no/other envs changes what the sidebar offers); no focus -> all tree envs.
        environmentNames: scopedEnvNames,
        activeEnvironment: effectiveEnvironment,
        // Exposed value = the ACTIVE request's folded `.env` (nearest folder wins,
        // root base), so token highlighting/preview match what a send resolves. The
        // raw root-base `processEnv` state is read directly where folding happens
        // (sendRequest/openCodeGen/setTokenValue), not from this exposed field.
        processEnv:
          activeRequestId !== null
            ? resolveProcessEnv(tree, activeRequestId, processEnv)
            : processEnv,
        rootProcessEnv: processEnv,
        envText,
        editTarget,
        isEditorActive,
        openConfigEditor,
        closeEditor: requestCloseEditor,
        saveNodeConfig,
        saveFolder,
        saveFolderConfigDoc,
        setFolderEnvColor,
        saveRequestNode,
        saveActiveRequest,
        dirtyRequestIds,
        saveEnv,
        setTokenValue,
        revealTokenSource,
        revealTarget,
        paramsReveal,
        registerActiveEditor,
        saveActiveEditor,
        saveActive,
        editorDirty,
        pendingClose,
        popupCanSave,
        requestCloseRequest,
        requestCloseOthers,
        requestCloseAll,
        requestCloseEditor,
        confirmPendingClose:
          pendingOwner === null
            ? confirmPendingClose
            : () => forPane(pendingOwner).confirmPendingClose(),
        savePendingClose:
          pendingOwner === null
            ? savePendingClose
            : () => forPane(pendingOwner).savePendingClose(),
        cancelPendingClose,
        setActiveEnvironment: (name: string | null) => {
          log.info(`[env] selected name=${name ?? "none"}`);
          setActiveEnvironmentState(name);
          onActiveEnvironmentChangeRef.current?.(name);
        },
        isSettingsOpen,
        isSettingsActive,
        toggleFolder,
        collapseFolder,
        expandFolder,
        collapseAllFolders,
        expandAllFolders,
        selectNode,
        focusNode,
        revealNode,
        revealRowId,
        consumeRevealRow,
        selectedIds,
        selectInTree,
        clearSelection,
        setActiveRequest,
        reorderRequests,
        moveNode,
        moveNodes,
        closeRequest,
        closeAllRequests,
        renamingNodeId,
        beginRename,
        commitRename,
        cancelRename,
        newFolder,
        duplicateNode,
        pendingDelete,
        requestDeleteNode,
        confirmPendingDelete,
        cancelPendingDelete,
        setRequestBody,
        setRequestBodyMode,
        setRequestForm,
        setRequestGraphqlQuery,
        setRequestGraphqlVariables,
        setRequestUrl,
        setRequestMethod,
        setRequestHttpVersion,
        setRequestPathParams,
        setRequestQueryParams,
        setRequestConfig,
        sendRequest,
        cancelRequest,
        setRequestTab: setActiveRequestTab,
        setResponseTab: setActiveResponseTab,
        openSettings,
        closeSettings,
        newRequest,
        resolveActiveWire,
        isCodeGenOpen,
        openCodeGen,
        closeCodeGen,
        isCurlImportOpen,
        openCurlImport,
        closeCurlImport,
        importCurl,
        importBruno,
        importPostman,
        importOpenapi,
        exportBruno,
        exportPostman,
        exportOpenapi,
        focusUrlNonce,
        pendingPanelFocus,
        requestPanelFocus,
        consumePanelFocus,
        registerPanelGroup,
        getPanelGroup,
        ...paneApi,
      };
    };

    const top = forPane(panes.focusedPaneId);
    return top;
  }, [
    tree,
    workspaceName,
    isWorkspaceWritable,
    isLoading,
    consoleLines,
    expandedFolderIds,
    selectedNodeId,
    selectedIds,
    selectAnchorId,
    panes,
    editor,
    activeEnvironment,
    pendingClosePaneId,
    requestsById,
    responseStates,
    processEnv,
    envText,
    dirtyRequestIds,
    requestOverrides,
    draftRequests,
    pendingClose,
    pendingDelete,
    isCurlImportOpen,
    isCodeGenOpen,
    revealTarget,
    paramsReveal,
    renamingNodeId,
    focusUrlNonce,
    pendingPanelFocus,
    requestPanelFocus,
    consumePanelFocus,
    registerPanelGroup,
    getPanelGroup,
    revealRowId,
    consumeRevealRow,
    activeEditor,
    editorDirty,
    popupCanSave,
    registerActiveEditor,
  ]);

  const logLinesValue = useMemo<LogLinesContextValue>(
    () => ({ logLines, appendLogLine, clearLogLines }),
    [logLines, appendLogLine, clearLogLines],
  );

  return (
    <LogLinesContext.Provider value={logLinesValue}>
      <WorkspaceContext.Provider value={value}>
        {children}
      </WorkspaceContext.Provider>
    </LogLinesContext.Provider>
  );
}

// Re-provides the workspace for ONE pane's subtree: the tab fields + tab actions point at that pane
// (not the focused one), so the tab bar and the request/folder/settings views render unchanged
// inside each pane.
export function PaneScope({
  paneId,
  children,
}: {
  paneId: string;
  children: ReactNode;
}) {
  const workspace = useWorkspace();
  const value = useMemo(() => workspace.paneValue(paneId), [workspace, paneId]);
  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return value;
}

export function useLogLines(): LogLinesContextValue {
  const value = useContext(LogLinesContext);
  if (!value) {
    throw new Error("useLogLines must be used within a WorkspaceProvider");
  }
  return value;
}
