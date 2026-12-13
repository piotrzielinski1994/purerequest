import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { SettingsProvider } from "@/lib/settings/settings-context";
import type { FolderNode, RequestNode, TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";

// purerequest uses the raw env color for --border (its #rrggbbaa alpha pair IS the
// tint - no color-mix), so the override is the hex EXACTLY. Read it off the shell
// root the design contract pins it to.
function shellEl(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '[data-slot="resizable-panel-group"]',
  );
}
function shellBorderToken(): string {
  return shellEl()?.style.getPropertyValue("--border").trim() ?? "";
}
// SettingsProvider gates its children on an async store.load(), so the shell
// mounts a tick after render; wait for it before reading the token.
const waitForShell = () => waitFor(() => expect(shellEl()).not.toBeNull());

const RED = "#dc262680";
const GREEN = "#16a34a80";

const request = (id: string, name: string): RequestNode => ({
  kind: "request",
  id,
  name,
  method: "GET",
  url: "https://api/x",
  body: emptyBody(),
  params: emptyParams(),
  config: {},
});

// f-a: colored red for prod, green for local (envs prod+local on the folder)
//   GET req-a
// f-prod: colored red for prod only (env prod)
//   GET req-prod
// f-parent (red for prod) > f-child (uncolored) > GET req-deep   (inherit)
// f-staging: env "staging" only, no colors
//   GET req-staging
const fA: FolderNode = {
  kind: "folder",
  id: "f-a",
  name: "A",
  config: {
    environments: [
      { name: "prod", variables: [] },
      { name: "local", variables: [] },
    ],
  },
  environmentColors: { prod: RED, local: GREEN },
  children: [request("req-a", "in-a")],
};
const fProd: FolderNode = {
  kind: "folder",
  id: "f-prod",
  name: "ProdOnly",
  config: { environments: [{ name: "prod", variables: [] }] },
  environmentColors: { prod: RED },
  children: [request("req-prod", "in-prod")],
};
const fParent: FolderNode = {
  kind: "folder",
  id: "f-parent",
  name: "Parent",
  config: { environments: [{ name: "prod", variables: [] }] },
  environmentColors: { prod: RED },
  children: [
    {
      kind: "folder",
      id: "f-child",
      name: "Child",
      config: {},
      children: [request("req-deep", "deep")],
    },
  ],
};
const fStaging: FolderNode = {
  kind: "folder",
  id: "f-staging",
  name: "Staging",
  config: { environments: [{ name: "staging", variables: [] }] },
  children: [request("req-staging", "in-staging")],
};

const tree: TreeNode[] = [fA, fProd, fParent, fStaging];

// Drives the seams the border follows: the active environment and the active tab.
function BorderProbe() {
  const { setActiveEnvironment, setActiveRequest } = useWorkspace();
  return (
    <div>
      <button type="button" onClick={() => setActiveEnvironment("prod")}>
        env prod
      </button>
      <button type="button" onClick={() => setActiveEnvironment("local")}>
        env local
      </button>
      <button type="button" onClick={() => setActiveEnvironment("staging")}>
        env staging
      </button>
      <button type="button" onClick={() => setActiveRequest("req-a")}>
        tab a
      </button>
      <button type="button" onClick={() => setActiveRequest("req-staging")}>
        tab staging
      </button>
    </div>
  );
}

function renderLayout(opts: {
  activeEnvironment?: string;
  activeRequestId?: string;
  openRequestIds?: string[];
}) {
  return render(
    <SettingsProvider store={createInMemorySettingsStore()}>
      <WorkspaceProvider
        tree={tree}
        activeEnvironment={opts.activeEnvironment}
        initialExpandedIds={[
          "f-a",
          "f-prod",
          "f-parent",
          "f-child",
          "f-staging",
        ]}
        initialActiveRequestId={opts.activeRequestId}
        initialOpenRequestIds={opts.openRequestIds}
      >
        <BorderProbe />
        <WorkspaceLayout />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

describe("shell --border by active env + active tab (AC-004, AC-005)", () => {
  // AC-004, TC-005 - behavior: active env prod + active request in a folder colored
  // red for prod overrides --border with that color.
  it("should override --border with the active env's color if the active request is in a colored folder", async () => {
    renderLayout({ activeEnvironment: "prod", activeRequestId: "req-a" });
    await waitForShell();

    expect(shellBorderToken()).toBe(RED);
  });

  // AC-005, E-1 - behavior: no active env -> no override even though the folder has
  // colors (asserted by switching: starts red under prod, clears when env unset).
  it("should not override --border if there is no active environment", async () => {
    const user = userEvent.setup();
    renderLayout({ activeEnvironment: "prod", activeRequestId: "req-a" });
    await waitForShell();
    expect(shellBorderToken()).toBe(RED);

    // staging is not in f-a's chain envs, so picking it resets to No Environment.
    await user.click(screen.getByRole("button", { name: /^env staging$/i }));

    expect(shellBorderToken()).toBe("");
  });
});

describe("shell --border clears on tab change out of env scope (AC-010)", () => {
  // AC-010, TC-010 - behavior: with prod active and a request in f-a (has prod) the
  // border is red; switching the active tab to a request whose chain lacks prod
  // resets the active env and clears the border.
  it("should clear --border if the active tab switches to a node whose chain lacks the active env", async () => {
    const user = userEvent.setup();
    renderLayout({
      activeEnvironment: "prod",
      activeRequestId: "req-a",
      openRequestIds: ["req-a", "req-staging"],
    });
    await waitForShell();
    expect(shellBorderToken()).toBe(RED);

    await user.click(screen.getByRole("button", { name: /^tab staging$/i }));

    expect(shellBorderToken()).toBe("");
  });
});
