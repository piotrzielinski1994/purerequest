import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SidebarTree } from "@/components/workspace/sidebar-tree";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import type { TreeNode } from "@/lib/workspace/model";
import { bodyFixtureTree, fixtureTree, sessionRequest } from "./fixtures";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

type Level = keyof typeof log;

const messages = (level: Level): string[] =>
  log[level].mock.calls.map((call) => String(call[0]));

const resetLog = () => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
};

type OnTreeChange = (
  tree: TreeNode[],
) => Promise<{ ok: true } | { ok: false; error: string }>;

const persistOk = () => vi.fn<OnTreeChange>().mockResolvedValue({ ok: true });

beforeEach(() => {
  resetLog();
});

function ActionProbe() {
  const {
    commitRename,
    moveNode,
    selectInTree,
    requestDeleteNode,
    confirmPendingDelete,
    pendingDelete,
    requestCloseOthers,
    openRequestIds,
    tree,
  } = useWorkspace();
  return (
    <div>
      <span data-testid="open-count">{openRequestIds.length}</span>
      <span data-testid="pending-delete">
        {pendingDelete ? pendingDelete.ids.length : 0}
      </span>
      <span data-testid="root-names">
        {tree.map((node) => node.name).join(",")}
      </span>
      <button
        type="button"
        onClick={() => commitRename("folder-users", "accounts")}
      >
        rename users
      </button>
      <button
        type="button"
        onClick={() =>
          moveNode("req-session", { parentId: "folder-users", index: 0 })
        }
      >
        move session
      </button>
      <button
        type="button"
        onClick={() => {
          selectInTree("req-json-body", "replace");
          selectInTree("req-other-body", "toggle");
          selectInTree("req-empty-body", "toggle");
        }}
      >
        select three
      </button>
      <button type="button" onClick={() => requestDeleteNode("req-json-body")}>
        delete selection
      </button>
      <button type="button" onClick={() => confirmPendingDelete()}>
        confirm delete
      </button>
      <button type="button" onClick={() => requestCloseOthers("req-json-body")}>
        close others
      </button>
    </div>
  );
}

function renderProbe(opts: {
  tree: TreeNode[];
  onTreeChange?: OnTreeChange;
  openIds?: string[];
  activeId?: string;
}) {
  return render(
    <WorkspaceProvider
      tree={opts.tree}
      initialExpandedIds={["folder-auth", "folder-oauth", "folder-users"]}
      initialOpenRequestIds={opts.openIds}
      initialActiveRequestId={opts.activeId}
      onTreeChange={opts.onTreeChange ?? persistOk()}
    >
      <ActionProbe />
    </WorkspaceProvider>,
  );
}

describe("tree change log lines (AC-005, AC-013)", () => {
  // AC-005, AC-013, TC-009 - side-effect-contract: one [tree] info line names the new name.
  it("should write one [tree] info line naming the new name if a node is renamed", async () => {
    const user = userEvent.setup();
    renderProbe({ tree: fixtureTree });
    resetLog();

    await user.click(screen.getByRole("button", { name: /rename users/i }));

    await waitFor(() => {
      const treeLines = messages("info").filter((line) =>
        line.startsWith("[tree]"),
      );
      expect(treeLines).toHaveLength(1);
      expect(treeLines[0]).toContain("accounts");
    });
  });

  // AC-005, AC-009, TC-010 - side-effect-contract: a failed move persist writes an error line with the reason.
  it("should write one error line with the reason if persisting a move fails", async () => {
    const user = userEvent.setup();
    const onTreeChange = vi
      .fn<OnTreeChange>()
      .mockResolvedValue({ ok: false, error: "EACCES: permission denied" });
    renderProbe({ tree: fixtureTree, onTreeChange });
    resetLog();

    await user.click(screen.getByRole("button", { name: /move session/i }));

    await waitFor(() => {
      const failures = messages("error").filter(
        (line) =>
          /^\[(workspace|tree)\]/.test(line) &&
          line.includes("EACCES: permission denied"),
      );
      expect(failures).toHaveLength(1);
    });
  });

  // AC-005, TC-011 - side-effect-contract: a multi-select delete writes one line with count=3.
  it("should write one [tree] line with count=3 if three selected nodes are deleted", async () => {
    const user = userEvent.setup();
    renderProbe({ tree: bodyFixtureTree });

    await user.click(screen.getByRole("button", { name: /select three/i }));
    await user.click(screen.getByRole("button", { name: /delete selection/i }));
    await waitFor(() => {
      expect(screen.getByTestId("pending-delete")).toHaveTextContent("3");
    });
    resetLog();

    await user.click(screen.getByRole("button", { name: /confirm delete/i }));

    await waitFor(() => {
      const treeLines = messages("info").filter((line) =>
        line.startsWith("[tree]"),
      );
      expect(treeLines).toHaveLength(1);
      expect(treeLines[0]).toContain("count=3");
    });
  });
});

describe("tab log lines (AC-006)", () => {
  const fourTabTree: TreeNode[] = [...bodyFixtureTree, sessionRequest];

  // AC-006, TC-012 - side-effect-contract: close-others names the closed count.
  it("should write one [tabs] info line with count=3 if close-others runs with 4 open tabs", async () => {
    const user = userEvent.setup();
    renderProbe({
      tree: fourTabTree,
      openIds: [
        "req-json-body",
        "req-other-body",
        "req-empty-body",
        "req-session",
      ],
      activeId: "req-json-body",
    });
    resetLog();

    await user.click(screen.getByRole("button", { name: /close others/i }));

    expect(screen.getByTestId("open-count")).toHaveTextContent("1");
    const tabLines = messages("info").filter((line) =>
      line.startsWith("[tabs]"),
    );
    expect(tabLines).toHaveLength(1);
    expect(tabLines[0]).toContain("count=3");
  });

  // AC-006, TC-013 - side-effect-contract: one open tab still logs count=0, no error.
  it("should write a [tabs] line with count=0 and no error if close-others runs with 1 open tab", async () => {
    const user = userEvent.setup();
    renderProbe({
      tree: fourTabTree,
      openIds: ["req-json-body"],
      activeId: "req-json-body",
    });
    resetLog();

    await user.click(screen.getByRole("button", { name: /close others/i }));

    expect(screen.getByTestId("open-count")).toHaveTextContent("1");
    const tabLines = messages("info").filter((line) =>
      line.startsWith("[tabs]"),
    );
    expect(tabLines).toHaveLength(1);
    expect(tabLines[0]).toContain("count=0");
    expect(log.error).not.toHaveBeenCalled();
  });
});

function EditProbe() {
  const { setRequestUrl, saveActive } = useWorkspace();
  const typed = useRef("https://typed.test/");
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          typed.current += "a";
          setRequestUrl("req-session", typed.current);
        }}
      >
        type url char
      </button>
      <button type="button" onClick={() => saveActive()}>
        save active
      </button>
    </div>
  );
}

describe("high-frequency actions (AC-015)", () => {
  // AC-015, TC-033 - side-effect-contract: nav and keystrokes write no info line; the save writes one.
  it("should write no info line for tree navigation or keystrokes and exactly one if the edit is saved", async () => {
    const user = userEvent.setup();
    const store = createInMemorySettingsStore({
      ...DEFAULT_SETTINGS,
      shortcuts: {},
    });
    render(
      <SettingsProvider store={store}>
        <WorkspaceProvider
          tree={fixtureTree}
          initialExpandedIds={["folder-auth", "folder-oauth"]}
          initialOpenRequestIds={["req-session"]}
          initialActiveRequestId="req-session"
          onTreeChange={persistOk()}
        >
          <SidebarTree />
          <EditProbe />
        </WorkspaceProvider>
      </SettingsProvider>,
    );
    await screen.findByRole("tree", { name: /collection/i });
    screen.getByRole("treeitem", { name: "Auth" }).focus();
    resetLog();

    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");

    expect(screen.getByRole("treeitem", { name: "Users" })).toHaveFocus();
    expect(log.info).not.toHaveBeenCalled();

    for (let index = 0; index < 5; index += 1) {
      await user.click(screen.getByRole("button", { name: /type url char/i }));
    }

    expect(log.info).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /save active/i }));

    await waitFor(() => {
      expect(log.info).toHaveBeenCalledTimes(1);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(log.info).toHaveBeenCalledTimes(1);
  });
});
