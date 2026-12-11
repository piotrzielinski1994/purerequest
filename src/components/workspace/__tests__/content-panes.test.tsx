import { MAIN_PANE_ID, type PanesState } from "@pziel/pureui";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useRef } from "react";
import { describe, expect, it } from "vitest";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import type { PaneState } from "@/lib/workspace/pane-state";
import { fixtureTree } from "./fixtures";

function OpenFolderEditor() {
  const { openConfigEditor } = useWorkspace();
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      openConfigEditor("folder-auth");
    }
  }, [openConfigEditor]);
  return null;
}

function renderLayout({
  openIds = ["req-profile", "req-token"],
  initialPanes,
  extra,
}: {
  openIds?: string[];
  initialPanes?: PanesState<PaneState>;
  extra?: React.ReactNode;
} = {}) {
  const store = createInMemorySettingsStore({ ...DEFAULT_SETTINGS });
  return render(
    <SettingsProvider store={store}>
      <WorkspaceProvider
        tree={fixtureTree}
        initialOpenRequestIds={openIds}
        initialActiveRequestId={openIds.at(-1)}
        initialPanes={initialPanes}
      >
        <WorkspaceLayout />
        {extra}
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

const panes = () => screen.getAllByRole("region", { name: "Pane" });
const tabNames = (pane: HTMLElement) =>
  within(within(pane).getByRole("tablist", { name: "Open requests" }))
    .getAllByRole("tab")
    .map((tab) => tab.textContent?.replace(/^(GET|POST|PUT|PATCH|DELETE)/, ""));
const press = (init: KeyboardEventInit) =>
  fireEvent.keyDown(document.body, { ctrlKey: true, altKey: true, ...init });
const splitRight = () => press({ key: "\\", code: "Backslash" });

describe("content panes", () => {
  it("should move the active tab into a new pane on the right", async () => {
    renderLayout();
    await screen.findByRole("region", { name: /console/i });

    splitRight();

    expect(panes()).toHaveLength(2);
    expect(tabNames(panes()[0])).toEqual(["profile"]);
    expect(tabNames(panes()[1])).toEqual(["token"]);
  });

  it("should close the pane the focus moved to", async () => {
    renderLayout();
    await screen.findByRole("region", { name: /console/i });

    press({ key: "|", code: "Backslash", shiftKey: true });
    press({ key: "ArrowUp" });
    press({ key: "W", code: "KeyW", shiftKey: true });

    expect(panes()).toHaveLength(1);
    expect(tabNames(panes()[0])).toEqual(["token"]);
  });

  it("should remove a pane when its last tab is closed", async () => {
    const user = userEvent.setup();
    renderLayout();
    await screen.findByRole("region", { name: /console/i });
    splitRight();

    await user.click(
      within(panes()[1]).getByRole("button", { name: "Close token" }),
    );

    expect(panes()).toHaveLength(1);
    expect(tabNames(panes()[0])).toEqual(["profile"]);
  });

  it("should keep a request's unsaved edits when it closes in one pane but stays open in another", async () => {
    const user = userEvent.setup();
    renderLayout({ openIds: ["req-profile"] });
    await screen.findByRole("region", { name: /console/i });
    splitRight();
    // (user.type into the URL loses focus mid-way inside the full layout under jsdom, even
    // without panes - change the value directly.)
    const url = within(panes()[1]).getByRole("textbox", { name: "URL" });
    fireEvent.change(url, { target: { value: "https://edited.example" } });
    expect(
      within(panes()[0]).getByRole("textbox", { name: "URL" }),
    ).toHaveValue("https://edited.example");

    await user.click(
      within(panes()[0]).getByRole("button", { name: "Close profile" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(panes()).toHaveLength(1);
    expect(
      within(panes()[0]).getByRole("textbox", { name: "URL" }),
    ).toHaveValue("https://edited.example");
  });

  it("should show the folder config editor only in the pane focused when it opened", async () => {
    renderLayout({ extra: <OpenFolderEditor /> });
    await screen.findByRole("region", { name: /console/i });
    await within(panes()[0]).findByRole("button", {
      name: "Close config editor",
    });

    splitRight();

    expect(
      within(panes()[0]).getByRole("button", { name: "Close config editor" }),
    ).toBeInTheDocument();
    expect(
      within(panes()[1]).queryByRole("button", { name: "Close config editor" }),
    ).not.toBeInTheDocument();
  });

  it("should restore a persisted layout, dropping tabs that no longer exist", async () => {
    renderLayout({
      initialPanes: {
        panes: {
          [MAIN_PANE_ID]: {
            id: MAIN_PANE_ID,
            tabIds: ["req-profile", "req-gone"],
            activeTabId: "req-gone",
            state: { requestTab: "headers", responseTab: "response" },
          },
          right: {
            id: "right",
            tabIds: ["req-gone"],
            activeTabId: "req-gone",
            state: { requestTab: "params", responseTab: "response" },
          },
          below: {
            id: "below",
            tabIds: ["req-session"],
            activeTabId: "req-session",
            state: { requestTab: "params", responseTab: "response" },
          },
        },
        layout: {
          kind: "split",
          id: "s1",
          orientation: "horizontal",
          ratio: 0.5,
          first: { kind: "pane", paneId: MAIN_PANE_ID },
          second: {
            kind: "split",
            id: "s2",
            orientation: "vertical",
            ratio: 0.5,
            first: { kind: "pane", paneId: "right" },
            second: { kind: "pane", paneId: "below" },
          },
        },
        focusedPaneId: "right",
      },
    });
    await screen.findByRole("region", { name: /console/i });

    await waitFor(() => {
      expect(panes()).toHaveLength(2);
    });
    expect(tabNames(panes()[0])).toEqual(["profile"]);
    expect(tabNames(panes()[1])).toEqual(["session"]);
  });
});
