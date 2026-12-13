import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Content } from "@/components/workspace/content";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import type { ConfigScope, TreeNode } from "@/lib/workspace/model";
import { authOf, emptyBody, emptyParams } from "@/lib/workspace/model";
import { createFakeHttpClient } from "./fake-http-client";

const FOLDER_CONFIG: ConfigScope = {
  variables: [{ key: "baseUrl", value: "https://api.example.com" }],
  headers: [{ key: "Accept", value: "application/json" }],
  auth: authOf({ active: "bearer", token: "folder-token" }),
  scripts: { pre: "// folder pre-request" },
  environments: [
    {
      name: "local",
      variables: [{ key: "baseUrl", value: "http://localhost:8080" }],
    },
  ],
};

const tree: TreeNode[] = [
  {
    kind: "folder",
    id: "folder-1",
    name: "Auth",
    config: FOLDER_CONFIG,
    children: [
      {
        kind: "request",
        id: "req-1",
        name: "Req",
        method: "GET",
        url: "https://api/get",
        body: emptyBody(),
        params: emptyParams(),
        config: {},
      },
    ],
  },
];

function OpenFolder() {
  const { openConfigEditor, saveActiveEditor } = useWorkspace();
  return (
    <>
      <button type="button" onClick={() => openConfigEditor("folder-1")}>
        open folder
      </button>
      <button type="button" onClick={saveActiveEditor}>
        fire shortcut
      </button>
    </>
  );
}

function renderContent(onTreeChange = vi.fn().mockResolvedValue({ ok: true })) {
  const store = createInMemorySettingsStore({ ...DEFAULT_SETTINGS });
  return render(
    <SettingsProvider store={store}>
      <WorkspaceProvider
        tree={tree}
        httpClient={createFakeHttpClient()}
        onTreeChange={onTreeChange}
      >
        <OpenFolder />
        <Content />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

describe("FolderPane", () => {
  // behavior: the Vars sub-tab lists the folder's variables
  it("should show the folder variables in the Vars sub-tab", async () => {
    const user = userEvent.setup();
    renderContent();

    await user.click(
      await screen.findByRole("button", { name: /open folder/i }),
    );

    expect(await screen.findByDisplayValue("baseUrl")).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("https://api.example.com"),
    ).toBeInTheDocument();
  });

  // behavior: the Headers sub-tab lists the folder's headers
  it("should show the folder headers in the Headers sub-tab", async () => {
    const user = userEvent.setup();
    renderContent();

    await user.click(
      await screen.findByRole("button", { name: /open folder/i }),
    );
    const tablist = await screen.findByRole("tablist", {
      name: /folder sections/i,
    });
    await user.click(within(tablist).getByRole("tab", { name: "Headers" }));

    expect(await screen.findByDisplayValue("Accept")).toBeInTheDocument();
  });
});
