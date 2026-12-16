import { openSearchPanel } from "@codemirror/search";
import { EditorView } from "@codemirror/view";
import {
  CommandPalette,
  type FolderPicker,
  isPaneActionId,
  PANE_ACTION_IDS,
  PANEL_RESIZE_STEP,
  type PaletteCommand,
  type PaneActionId,
  type PanelResizeTarget,
  paneCount,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  resolveFocusedPanel,
  resolveFolderTarget,
  runPaneAction,
  stepLayout,
  useActionHotkeys,
  useWindowController,
} from "@pziel/pureui";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CloseConfirmDialog } from "@/components/workspace/close-confirm-dialog";
import { CodeGenDialog } from "@/components/workspace/code-gen-dialog";
import { Console } from "@/components/workspace/console";
import { Content } from "@/components/workspace/content";
import { CurlImportDialog } from "@/components/workspace/curl-import-dialog";
import { DeleteConfirmDialog } from "@/components/workspace/delete-confirm-dialog";
import { RequestQuickOpen } from "@/components/workspace/request-quick-open";
import {
  useLogLines,
  useWorkspace,
} from "@/components/workspace/workspace-context";
import type { PanelGroupHandle } from "@/components/workspace/workspace-context/types";
import type { BrunoCollectionReader } from "@/lib/bruno/reader";
import { log } from "@/lib/logging/log";
import type { OpenapiReader } from "@/lib/openapi/reader";
import type { PostmanCollectionReader } from "@/lib/postman/reader";
import { useSettings } from "@/lib/settings/settings-context";
import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
} from "@/lib/shortcuts/registry";
import { useEffectiveShortcuts } from "@/lib/shortcuts/use-effective-shortcuts";
import { useThemeToggle } from "@/lib/theme/theme-context";
import { toggleFullscreen } from "@/lib/window/toggle-fullscreen";
import { buildQuickOpenEntries } from "@/lib/workspace/quick-open";

// Open the find panel on a snapshotted CodeMirror view. Find has no global toggle - each
// editor owns its own Cmd+F (CM keymap) - so the palette can't just re-fire the keystroke:
// the modal traps focus, and CM's keymap ignores synthetic KeyboardEvents (it reads keyCode,
// not `key`). Instead the palette snapshots the focused EditorView on open and drives
// openSearchPanel directly, matching how panel-resize snapshots its focused target.
function openFindOn(view: EditorView | null) {
  if (view === null) {
    return;
  }
  view.focus();
  openSearchPanel(view);
}

const PALETTE_GROUPS = ["", "Panes"];

export function Main({
  picker,
  reader,
  postmanReader,
  openapiReader,
}: {
  picker?: FolderPicker;
  reader?: BrunoCollectionReader;
  postmanReader?: PostmanCollectionReader;
  openapiReader?: OpenapiReader;
}) {
  const {
    settings,
    saveLayout,
    saveConsoleHidden,
    saveSidebarHidden,
    saveWorkspacePath,
  } = useSettings();
  const windowController = useWindowController();
  const {
    tree,
    openRequestIds,
    activeRequestId,
    selectedNodeId,
    isEditorActive,
    editTarget,
    revealNode,
    requestsById,
    openConfigEditor,
    collapseFolder,
    expandFolder,
    collapseAllFolders,
    expandAllFolders,
    setActiveRequest,
    requestCloseRequest,
    requestCloseOthers,
    requestCloseAll,
    requestCloseEditor,
    openSettings,
    closeSettings,
    newRequest,
    newFolder,
    duplicateNode,
    beginRename,
    requestDeleteNode,
    sendRequest,
    cancelRequest,
    clearConsole,
    addEnvironment,
    deleteEnvironment,
    saveActive,
    openCodeGen,
    openCurlImport,
    importBruno,
    importPostman,
    importOpenapi,
    exportBruno,
    exportPostman,
    exportOpenapi,
    requestPanelFocus,
    registerPanelGroup,
    getPanelGroup,
    panes,
    splitPane,
    closePane,
    focusPaneInDirection,
  } = useWorkspace();
  const { clearLogLines } = useLogLines();
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isQuickOpenOpen, setIsQuickOpenOpen] = useState(false);

  const toggleTheme = useThemeToggle();

  const stepRequest = (delta: number) => {
    if (activeRequestId === null) {
      return;
    }
    const index = openRequestIds.indexOf(activeRequestId);
    if (index === -1) {
      return;
    }
    const next =
      openRequestIds[
        (index + delta + openRequestIds.length) % openRequestIds.length
      ];
    setActiveRequest(next);
  };

  const openWorkspace = () => {
    if (!picker) {
      toast.error("Workspace picker not available");
      return;
    }
    log.info("[workspace] opening picker");
    picker
      .pick()
      .then((path) => {
        if (path === null) {
          log.info("[workspace] picker cancelled");
          return;
        }
        log.info(`[workspace] selected workspace path=${JSON.stringify(path)}`);
        toast(`Opening workspace: ${path}`);
        saveWorkspacePath(path);
      })
      .catch((error) => {
        const msg = String(error);
        log.error(`[workspace] pick failed reason=${msg}`);
        toast.error(`Failed to open workspace: ${msg}`);
      });
  };

  const runImport = <T,>(
    kind: string,
    pick: () => Promise<T | null>,
    apply: (picked: T) => void,
  ) => {
    log.info(`[import] start kind=${kind}`);
    pick()
      .then((picked) => {
        if (picked === null) {
          log.info(`[import] cancelled kind=${kind}`);
          return;
        }
        apply(picked);
      })
      .catch((error) => {
        log.error(`[import] failed kind=${kind} reason=${String(error)}`);
      });
  };

  const importBrunoCollection = () => {
    if (!reader) {
      return;
    }
    runImport("bruno", reader.pick, (picked) =>
      importBruno(picked.files, picked.name),
    );
  };

  const importPostmanCollection = () => {
    if (!postmanReader) {
      return;
    }
    runImport("postman", postmanReader.pick, (picked) =>
      importPostman(picked.files, picked.name),
    );
  };

  const importOpenapiDocument = () => {
    if (!openapiReader) {
      return;
    }
    runImport("openapi", openapiReader.pick, (picked) =>
      importOpenapi(picked.text, picked.name),
    );
  };

  // The tree selection is the target for shortcut/palette ops; request-only ops
  // fall back to the active request tab.
  const targetNodeId = selectedNodeId ?? activeRequestId;

  // A palette entry or shortcut that acts on the selection / active tab is a no-op
  // when there is none; the skip still leaves a trace in the Logs.
  const skipAction = (id: ShortcutActionId) =>
    log.info(`[app] action skipped id=${id} reason=no-target`);

  const isEditableFocused = () => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) {
      return false;
    }
    return (
      el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.isContentEditable
    );
  };

  const mainGroupRef = useCallback(
    (handle: PanelGroupHandle | null) => registerPanelGroup("main", handle),
    [registerPanelGroup],
  );

  // The last panel the pointer interacted with. Clicking a blank (non-focusable)
  // area of the sidebar/console does not move DOM focus into it, so
  // `document.activeElement` alone can't tell a resize which panel is active;
  // this tracks the last-clicked panel (null when the last click was outside a
  // resizable panel, e.g. the content area) as the fallback target.
  const [pointerTarget, setPointerTarget] = useState<PanelResizeTarget<
    "workspace" | "main"
  > | null>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const next = resolveFocusedPanel(event.target as Element | null);
      setPointerTarget((current) =>
        current?.panelId === next?.panelId ? current : next,
      );
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // The panel focused when the command palette opened. Running a resize action
  // from the palette can't read `document.activeElement` (focus is trapped in
  // the modal), so it falls back to this snapshot.
  const [paletteResizeTarget, setPaletteResizeTarget] =
    useState<PanelResizeTarget<"workspace" | "main"> | null>(null);
  // The CodeMirror view focused when the palette opened, so the palette "Find" command can
  // reopen its search panel after the modal stole focus (see openFindOn).
  const [paletteFindTarget, setPaletteFindTarget] = useState<EditorView | null>(
    null,
  );
  const openPalette = () => {
    log.info("[layout] open command palette");
    setPaletteResizeTarget(
      resolveFocusedPanel(document.activeElement) ?? pointerTarget,
    );
    setPaletteFindTarget(
      document.activeElement instanceof HTMLElement
        ? EditorView.findFromDOM(document.activeElement)
        : null,
    );
    setIsPaletteOpen(true);
  };

  const resizeFocusedPanel = (deltaPct: number) => {
    const target =
      resolveFocusedPanel(document.activeElement) ??
      (isPaletteOpen ? paletteResizeTarget : pointerTarget);
    if (target === null) {
      return;
    }
    const handle = getPanelGroup(target.group);
    if (handle === null) {
      return;
    }
    handle.setLayout(stepLayout(handle.getLayout(), target, deltaPct));
  };

  const handlers: Partial<Record<ShortcutActionId, () => void>> = {
    "open-settings": openSettings,
    "close-settings": closeSettings,
    "toggle-console": () => {
      const nextHidden = !settings.consoleHidden;
      saveConsoleHidden(nextHidden);
      requestPanelFocus(nextHidden ? "content" : "console");
    },
    "toggle-sidebar": () => {
      const nextHidden = !settings.sidebarHidden;
      saveSidebarHidden(nextHidden);
      requestPanelFocus(nextHidden ? "content" : "sidebar");
    },
    "focus-sidebar": () => {
      log.info("[layout] focus sidebar");
      // Reveal if hidden, then focus. Never hides.
      if (settings.sidebarHidden) {
        saveSidebarHidden(false);
      }
      requestPanelFocus("sidebar");
    },
    "focus-toggle-sidebar": () => {
      log.info("[layout] focus or toggle sidebar");
      // Focus-first, toggle-second: hide only when the sidebar already owns focus.
      const sidebarFocused =
        resolveFocusedPanel(document.activeElement)?.panelId === "sidebar";
      if (!settings.sidebarHidden && sidebarFocused) {
        saveSidebarHidden(true);
        requestPanelFocus("content");
        return;
      }
      if (settings.sidebarHidden) {
        saveSidebarHidden(false);
      }
      requestPanelFocus("sidebar");
    },
    "toggle-theme": toggleTheme,
    "toggle-fullscreen": () => void toggleFullscreen(windowController),
    "next-request": () => stepRequest(1),
    "prev-request": () => stepRequest(-1),
    "close-request": () => {
      if (isEditorActive && editTarget !== null) {
        requestCloseEditor();
        return;
      }
      // Settings is a real tab now: Mod+W closes it (removes the tab), unlike Esc
      // which only deactivates. The active tab id (incl. the synthetic settings
      // id) routes through the same close path.
      if (activeRequestId !== null) {
        requestCloseRequest(activeRequestId);
      }
    },
    "close-other-requests": () => {
      if (activeRequestId === null) {
        skipAction("close-other-requests");
        return;
      }
      requestCloseOthers(activeRequestId);
    },
    "close-all-requests": () => requestCloseAll(),
    "new-request": () => newRequest(),
    "new-folder": () => newFolder(),
    "duplicate-node": () => {
      if (targetNodeId === null) {
        skipAction("duplicate-node");
        return;
      }
      duplicateNode(targetNodeId);
    },
    "rename-node": () => {
      if (targetNodeId === null) {
        skipAction("rename-node");
        return;
      }
      beginRename(targetNodeId);
    },
    "delete-node": () => {
      if (isEditableFocused()) {
        return;
      }
      if (targetNodeId === null) {
        skipAction("delete-node");
        return;
      }
      requestDeleteNode(targetNodeId);
    },
    "edit-node": () => {
      if (targetNodeId === null) {
        skipAction("edit-node");
        return;
      }
      openConfigEditor(targetNodeId);
    },
    "open-workspace": openWorkspace,
    "send-request": () => {
      if (activeRequestId === null) {
        skipAction("send-request");
        return;
      }
      sendRequest(activeRequestId);
    },
    "cancel-request": () => {
      if (activeRequestId === null) {
        skipAction("cancel-request");
        return;
      }
      cancelRequest(activeRequestId);
    },
    "clear-console": clearConsole,
    "clear-logs": clearLogLines,
    "add-environment": addEnvironment,
    "delete-environment": deleteEnvironment,
    "save-active-editor": saveActive,
    "copy-as-code": openCodeGen,
    "import-curl": openCurlImport,
    "import-bruno": importBrunoCollection,
    "import-postman": importPostmanCollection,
    "import-openapi": importOpenapiDocument,
    "export-bruno": () => exportBruno(selectedNodeId ?? undefined),
    "export-postman": () => exportPostman(selectedNodeId ?? undefined),
    "export-openapi": () => exportOpenapi(selectedNodeId ?? undefined),
    "open-quick-open": () => {
      log.info("[layout] open quick open");
      setIsQuickOpenOpen(true);
    },
    "collapse-folder": () => {
      const target = resolveFolderTarget(tree, selectedNodeId);
      if (target !== null) {
        log.info(`[tree] collapse id=${target}`);
        collapseFolder(target);
      }
    },
    "expand-folder": () => {
      const target = resolveFolderTarget(tree, selectedNodeId);
      if (target !== null) {
        log.info(`[tree] expand id=${target}`);
        expandFolder(target);
      }
    },
    "collapse-all-folders": collapseAllFolders,
    "expand-all-folders": expandAllFolders,
    "panel-expand": () => resizeFocusedPanel(PANEL_RESIZE_STEP),
    "panel-shrink": () => resizeFocusedPanel(-PANEL_RESIZE_STEP),
    ...(Object.fromEntries(
      PANE_ACTION_IDS.map((id) => [
        id,
        () =>
          runPaneAction(id, {
            split: splitPane,
            close: closePane,
            focus: focusPaneInDirection,
          }),
      ]),
    ) as Record<PaneActionId, () => void>),
  };

  const effective = useEffectiveShortcuts();
  useActionHotkeys(
    {
      ...handlers,
      "open-command-palette": openPalette,
    },
    effective,
  );

  // Find is palette-runnable but NOT a global hotkey: each CodeMirror surface owns
  // its own Cmd+F (CM keymap), so the palette re-fires the binding at the focused
  // surface rather than routing through the global hotkey layer.
  const paletteRuns: Partial<Record<ShortcutActionId, () => void>> = {
    ...handlers,
    "open-find": () => {
      log.info("[layout] open find");
      openFindOn(paletteFindTarget);
    },
  };
  // Pane commands sit under a "Panes" heading (split always; focus/close only with 2+ panes);
  // the rest stay in one heading-less group, as before.
  const hasMultiplePanes = paneCount(panes) > 1;
  const commands: PaletteCommand[] = SHORTCUT_ACTIONS.filter(
    (action) =>
      action.id !== "open-command-palette" &&
      (!isPaneActionId(action.id) ||
        action.id.startsWith("split-") ||
        hasMultiplePanes),
  )
    .map((action): PaletteCommand | null => {
      const run = paletteRuns[action.id];
      if (!run) {
        return null;
      }
      // A disabled action (empty binding list) shows no shortcut chip but is
      // still runnable from the palette; otherwise show its first binding.
      return {
        key: action.id,
        name: action.name,
        binding: effective[action.id][0] ?? "",
        group: isPaneActionId(action.id) ? "Panes" : "",
        run,
      };
    })
    .filter((command): command is PaletteCommand => command !== null);

  const palette = (
    <>
      <CommandPalette
        open={isPaletteOpen}
        onOpenChange={setIsPaletteOpen}
        groups={PALETTE_GROUPS}
        commands={commands}
      />
      <RequestQuickOpen
        open={isQuickOpenOpen}
        onOpenChange={setIsQuickOpenOpen}
        entries={buildQuickOpenEntries(tree)}
        onSelect={(id) => {
          revealNode(id);
          // A request reveal opens its tab (handled by revealNode); a folder
          // additionally opens its edit card, so quick-open lands on something
          // editable rather than just a highlighted row.
          if (!requestsById.has(id)) {
            openConfigEditor(id);
          }
        }}
      />
      <CloseConfirmDialog />
      <DeleteConfirmDialog />
      <CurlImportDialog />
      <CodeGenDialog />
    </>
  );

  if (settings.consoleHidden) {
    return (
      <div className="h-full">
        <Content />
        {palette}
      </div>
    );
  }

  return (
    <>
      <ResizablePanelGroup
        groupRef={mainGroupRef}
        orientation="vertical"
        className="h-full"
        defaultLayout={settings.layouts.main}
        onLayoutChanged={(layout) => saveLayout("main", layout)}
      >
        <ResizablePanel id="content" defaultSize="75%" minSize="30%">
          <Content />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel id="console" defaultSize="25%" minSize="10%">
          <Console />
        </ResizablePanel>
      </ResizablePanelGroup>
      {palette}
    </>
  );
}
