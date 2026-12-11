import {
  mergePanes as mergeSharedPanes,
  type PanesState as SharedPanesState,
  setPaneState,
} from "@pziel/pureui";
import type {
  RequestTab,
  ResponseTab,
} from "@/components/workspace/workspace-context/types";

// purerequest's per-pane app state for the shared @pziel/pureui panes: which request and response
// sub-tab the pane shows.
export type PaneState = { requestTab: RequestTab; responseTab: ResponseTab };

export type PanesState = SharedPanesState<PaneState>;

export const DEFAULT_PANE_STATE: PaneState = {
  requestTab: "params",
  responseTab: "response",
};

const REQUEST_TABS = new Set<string>([
  "vars",
  "auth",
  "headers",
  "params",
  "body",
  "script",
  "settings",
  "raw",
]);

const RESPONSE_TABS = new Set<string>([
  "response",
  "headers",
  "timing",
  "protocols",
]);

export function mergePaneState(raw: unknown): PaneState {
  const record =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>)
      : {};
  const { requestTab, responseTab } = record;
  return {
    requestTab:
      typeof requestTab === "string" && REQUEST_TABS.has(requestTab)
        ? (requestTab as RequestTab)
        : DEFAULT_PANE_STATE.requestTab,
    responseTab:
      typeof responseTab === "string" && RESPONSE_TABS.has(responseTab)
        ? (responseTab as ResponseTab)
        : DEFAULT_PANE_STATE.responseTab,
  };
}

export function mergePanes(value: unknown): PanesState | null {
  return mergeSharedPanes(value, mergePaneState);
}

export function setPaneTab<K extends keyof PaneState>(
  state: PanesState,
  paneId: string,
  key: K,
  tab: PaneState[K],
): PanesState {
  return setPaneState(state, paneId, (current) =>
    current[key] === tab ? current : { ...current, [key]: tab },
  );
}
