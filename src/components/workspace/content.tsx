import {
  MAIN_PANE_ID,
  Pane,
  PaneLayoutView,
  paneCount,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  useIsPaneFocused,
  usePane,
} from "@pziel/pureui";
import { useEffect, useMemo, useRef } from "react";
import { ContentHeader } from "@/components/workspace/content-header";
import { FolderPane } from "@/components/workspace/folder-pane";
import { RequestPane } from "@/components/workspace/request-pane";
import { ResponsePane } from "@/components/workspace/response-pane";
import { SettingsView } from "@/components/workspace/settings-view";
import { UrlBar } from "@/components/workspace/url-bar";
import {
  PaneScope,
  useWorkspace,
} from "@/components/workspace/workspace-context";
import { useSettings } from "@/lib/settings/settings-context";

function RequestView() {
  const { settings, saveLayout } = useSettings();
  // Panel ids render as DOM ids, so a pane other than the main one suffixes them. Every pane
  // seeds from the one persisted `content` layout; only the focused pane writes it back (a drag
  // focuses its pane first), so mounting a second pane never overwrites it.
  const paneId = usePane()?.paneId ?? MAIN_PANE_ID;
  const isPaneFocused = useIsPaneFocused();
  const suffix = paneId === MAIN_PANE_ID ? "" : `-${paneId}`;
  const requestId = `request${suffix}`;
  const responseId = `response${suffix}`;
  const seed = settings.layouts.content;
  const defaultLayout = useMemo(
    () =>
      seed?.request !== undefined && seed.response !== undefined
        ? { [requestId]: seed.request, [responseId]: seed.response }
        : undefined,
    [seed, requestId, responseId],
  );

  return (
    <>
      <UrlBar />
      <ResizablePanelGroup
        orientation="horizontal"
        className="flex-1"
        defaultLayout={defaultLayout}
        onLayoutChanged={(layout) => {
          const request = layout[requestId];
          const response = layout[responseId];
          if (
            isPaneFocused &&
            request !== undefined &&
            response !== undefined
          ) {
            saveLayout("content", { request, response });
          }
        }}
      >
        <ResizablePanel id={requestId} defaultSize="50%" minSize="20%">
          <RequestPane />
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel id={responseId} defaultSize="50%" minSize="20%">
          <ResponsePane />
        </ResizablePanel>
      </ResizablePanelGroup>
    </>
  );
}

function PaneBody() {
  const { isSettingsActive, isEditorActive, editTarget } = useWorkspace();
  if (isSettingsActive) {
    return <SettingsView />;
  }
  // The editor only owns the content area while it is the ACTIVE view; it can
  // stay open (its tab present) in the background while a request is active.
  if (isEditorActive && editTarget?.kind === "config") {
    return <FolderPane />;
  }
  return <RequestView />;
}

function PaneView({ paneId }: { paneId: string }) {
  const { panes, focusPane } = useWorkspace();
  return (
    <PaneScope paneId={paneId}>
      <Pane
        paneId={paneId}
        isFocused={panes.focusedPaneId === paneId}
        paneCount={paneCount(panes)}
        onActivate={focusPane}
      >
        <ContentHeader />
        <PaneBody />
      </Pane>
    </PaneScope>
  );
}

export function Content() {
  const { panes, setPaneSplitRatio, pendingPanelFocus, consumePanelFocus } =
    useWorkspace();
  const regionRef = useRef<HTMLDivElement>(null);

  // Hiding a panel returns focus here so it never lingers on the unmounted panel.
  useEffect(() => {
    if (pendingPanelFocus !== "content") {
      return;
    }
    regionRef.current?.focus();
    consumePanelFocus();
  }, [pendingPanelFocus, consumePanelFocus]);

  return (
    <div
      ref={regionRef}
      tabIndex={-1}
      data-testid="content-region"
      className="flex h-full flex-col outline-none"
    >
      <PaneLayoutView
        layout={panes.layout}
        renderPane={(paneId) => <PaneView key={paneId} paneId={paneId} />}
        onRatioCommit={setPaneSplitRatio}
      />
    </div>
  );
}
