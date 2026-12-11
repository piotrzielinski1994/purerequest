import { PANE_ACTION_IDS, PANE_SHORTCUT_ACTIONS } from "@pziel/pureui";
import { formatForDisplay } from "@tanstack/hotkeys";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { fixtureTree } from "./fixtures";

function renderShell(initialActiveRequestId = "req-profile") {
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    shortcuts: {},
  });
  return render(
    <SettingsProvider store={store}>
      <WorkspaceProvider
        tree={fixtureTree}
        consoleLines={["[12:00:00] Ready."]}
        initialExpandedIds={["folder-auth", "folder-oauth"]}
        initialActiveRequestId={initialActiveRequestId}
      >
        <WorkspaceLayout />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

// The tree-navigation + context-menu actions are handled inside the focused
// sidebar tree / tab bar (their onKeyDown), not via a global handler, so they
// are intentionally NOT listed in the command palette - running "Tree: next
// row" from a palette with no focused row is meaningless.
const CONTEXT_SCOPED_IDS = new Set<string>([
  "tree-nav-down",
  "tree-nav-up",
  "tree-nav-first",
  "tree-nav-last",
  "tree-expand",
  "tree-collapse",
  "tree-activate",
  "tree-extend-down",
  "tree-extend-up",
  "tree-move-down",
  "tree-move-up",
  "tree-outdent",
  "tree-nest",
  "open-context-menu",
]);

// Focus-pane / close-pane commands only make sense with 2+ panes, so the palette lists them only
// then (the split commands are always listed).
const MULTI_PANE_IDS = new Set<string>(
  PANE_ACTION_IDS.filter((id) => !id.startsWith("split-")),
);

const PALETTE_ACTIONS = SHORTCUT_ACTIONS.filter(
  (action) =>
    action.id !== "open-command-palette" &&
    !CONTEXT_SCOPED_IDS.has(action.id) &&
    !MULTI_PANE_IDS.has(action.id),
);

describe("command palette open/close (Mod+K)", () => {
  // AC-002, TC-001 — behavior
  it("should open the palette overlay if Mod+K fires and close it on Escape", async () => {
    const user = userEvent.setup();
    renderShell("req-profile");
    await screen.findByRole("region", { name: /console/i });

    await user.keyboard("{Control>}k{/Control}");

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  // AC-003, TC-002 — behavior
  it("should list every wired action except open-command-palette with its shortcut", async () => {
    const user = userEvent.setup();
    renderShell("req-profile");
    await screen.findByRole("region", { name: /console/i });

    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");

    for (const action of PALETTE_ACTIONS) {
      expect(within(dialog).getByText(action.name)).toBeInTheDocument();
      expect(
        within(dialog).getByText(formatForDisplay(action.defaultHotkey)),
      ).toBeInTheDocument();
    }

    const palette = SHORTCUT_ACTIONS.find(
      (a) => a.id === "open-command-palette",
    )!;
    expect(within(dialog).queryByText(palette.name)).not.toBeInTheDocument();
  });
});

describe("command palette Panes group", () => {
  it("should list focus/close pane commands under Panes only once a second pane exists", async () => {
    const user = userEvent.setup();
    renderShell("req-profile");
    await screen.findByRole("region", { name: /console/i });
    const name = (id: string) =>
      PANE_SHORTCUT_ACTIONS.find((action) => action.id === id)!.name;

    await user.keyboard("{Control>}k{/Control}");
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Panes")).toBeInTheDocument();
    expect(
      within(dialog).queryByText(name("close-pane")),
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByText(name("split-pane-right")));
    await waitFor(() => {
      expect(screen.getAllByRole("region", { name: "Pane" })).toHaveLength(2);
    });

    await user.keyboard("{Control>}k{/Control}");
    dialog = await screen.findByRole("dialog");
    for (const id of MULTI_PANE_IDS) {
      expect(within(dialog).getByText(name(id))).toBeInTheDocument();
    }
  });
});

describe("command palette run actions", () => {
  // AC-006, TC-004 — side-effect-contract
  it("should toggle the console and close the palette if Toggle console is run from it", async () => {
    const user = userEvent.setup();
    renderShell("req-profile");
    await screen.findByRole("region", { name: /console/i });

    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");

    await user.type(within(dialog).getByRole("combobox"), "console");
    await within(dialog).findByText("Toggle console");
    await user.keyboard("{Enter}");

    // The console pane disappears and the palette closes.
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /console/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // AC-007, TC-006 — side-effect-contract
  it("should toggle the sidebar and close the palette if Toggle sidebar is clicked", async () => {
    const user = userEvent.setup();
    renderShell("req-profile");
    await screen.findByRole("region", { name: /console/i });

    expect(
      screen.getByRole("tree", { name: /collection/i }),
    ).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");

    await user.click(within(dialog).getByText("Toggle sidebar"));

    await waitFor(() => {
      expect(
        screen.queryByRole("tree", { name: /collection/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
