import {
  closePaneAllTabs,
  closePaneOtherTabs,
  closePaneTab,
  paneIds,
  removeTabEverywhere,
} from "@pziel/pureui";
import { SETTINGS_TAB_ID } from "@/components/workspace/pane-tabs";
import type { WorkspaceInternals } from "@/components/workspace/workspace-context/types";
import { log } from "@/lib/logging/log";

export type TabsApi = {
  closeRequest: (id: string) => void;
  // Closes the tab in EVERY pane and drops its per-request state (a deleted request).
  closeRequestEverywhere: (id: string) => void;
  closeAllRequests: () => void;
  closeOthers: (id: string) => void;
  reorderRequests: (nextIds: string[]) => void;
  setActiveRequest: (id: string) => void;
  requestCloseRequest: (id: string) => void;
  requestCloseOthers: (id: string) => void;
  requestCloseAll: () => void;
  openSettings: () => void;
  closeSettings: () => void;
};

export function createTabs(internals: WorkspaceInternals): TabsApi {
  const {
    paneId,
    panes,
    setPanes,
    openRequestIds,
    activeRequestId,
    dirtyRequestIds,
    requestsById,
    preSettingsActiveId,
    setOpenRequestIds,
    setActiveRequestId,
    setRequestOverrides,
    setDraftRequests,
    setResponseStates,
    setIsEditorActive,
    setPendingClose,
  } = internals;

  const nameOf = (id: string) =>
    JSON.stringify(requestsById.get(id)?.name ?? id);

  // The tabs open in the OTHER panes: their per-request state (edits, draft, response) must
  // survive a close in this pane.
  const openElsewhere = new Set(
    paneIds(panes.layout)
      .filter((id) => id !== paneId)
      .flatMap((id) => panes.panes[id]?.tabIds ?? []),
  );

  // Drops the per-request state of the given ids (a closed draft is discarded entirely, never
  // written to disk).
  const discard = (ids: string[]) => {
    const drop = <V>(current: Map<string, V>) => {
      if (!ids.some((id) => current.has(id))) {
        return current;
      }
      const next = new Map(current);
      ids.forEach((id) => {
        next.delete(id);
      });
      return next;
    };
    setRequestOverrides(drop);
    setDraftRequests(drop);
    setResponseStates(drop);
  };

  const closeRequest = (id: string) => {
    setPanes((current) => closePaneTab(current, paneId, id));
    if (!openElsewhere.has(id)) {
      discard([id]);
    }
  };

  const closeRequestEverywhere = (id: string) => {
    setPanes((current) => removeTabEverywhere(current, id));
    discard([id]);
  };

  const closeAllRequests = () => {
    setPanes((current) => closePaneAllTabs(current, paneId));
    discard(openRequestIds.filter((id) => !openElsewhere.has(id)));
  };

  const closeOthers = (id: string) => {
    setPanes((current) => closePaneOtherTabs(current, paneId, id));
    setIsEditorActive(false);
    discard(
      openRequestIds.filter(
        (openId) => openId !== id && !openElsewhere.has(openId),
      ),
    );
  };

  // A dirty tab still open in another pane closes without the confirm: its edits stay there.
  const isDirtyHereOnly = (id: string) =>
    dirtyRequestIds.has(id) && !openElsewhere.has(id);

  const reorderRequests = (nextIds: string[]) =>
    setOpenRequestIds((current) => {
      const isPermutation =
        nextIds.length === current.length &&
        nextIds.every((id) => current.includes(id));
      return isPermutation ? nextIds : current;
    });

  const setActiveRequest = (id: string) => {
    log.info(`[tabs] activate id=${id} name=${nameOf(id)}`);
    setIsEditorActive(false);
    setActiveRequestId(id);
  };

  const requestCloseRequest = (id: string) => {
    log.info(`[tabs] close id=${id} name=${nameOf(id)} count=1`);
    if (isDirtyHereOnly(id)) {
      setPendingClose({ kind: "one", id });
      return;
    }
    closeRequest(id);
  };

  const requestCloseAll = () => {
    log.info(`[tabs] close all count=${openRequestIds.length}`);
    const hasDirtyOpen = openRequestIds.some(isDirtyHereOnly);
    if (hasDirtyOpen) {
      setPendingClose({ kind: "all" });
      return;
    }
    closeAllRequests();
  };

  const requestCloseOthers = (id: string) => {
    log.info(
      `[tabs] close others id=${id} name=${nameOf(id)} count=${openRequestIds.filter((openId) => openId !== id).length}`,
    );
    if (!openRequestIds.includes(id) || openRequestIds.length <= 1) {
      return;
    }
    const hasDirtyOther = openRequestIds.some(
      (openId) => openId !== id && isDirtyHereOnly(openId),
    );
    if (hasDirtyOther) {
      setPendingClose({ kind: "others", id });
      return;
    }
    closeOthers(id);
  };

  const openSettings = () => {
    log.info("[tabs] open settings");
    // Remember the pre-settings tab so Esc can return to it (only when
    // opening fresh, not re-activating from another tab).
    if (activeRequestId !== SETTINGS_TAB_ID) {
      preSettingsActiveId.current = activeRequestId;
    }
    setOpenRequestIds((current) =>
      current.includes(SETTINGS_TAB_ID)
        ? current
        : [...current, SETTINGS_TAB_ID],
    );
    setActiveRequestId(SETTINGS_TAB_ID);
    setIsEditorActive(false);
  };

  // Esc DEACTIVATES settings (returns to the workspace) but leaves the tab
  // open - it is closed only via its X / Mod+W / close-all, like a request.
  const closeSettings = () => {
    if (activeRequestId !== SETTINGS_TAB_ID) {
      return;
    }
    log.info("[tabs] close settings");
    const others = openRequestIds.filter((id) => id !== SETTINGS_TAB_ID);
    const prior = preSettingsActiveId.current;
    const target =
      prior !== null && others.includes(prior)
        ? prior
        : (others[others.length - 1] ?? null);
    setActiveRequestId(target);
  };

  return {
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
  };
}
