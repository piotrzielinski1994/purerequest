import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { setLogRedactions } from "@/lib/logging/redact";
import { createFakeScriptRunner } from "@/lib/scripts/fake-runner";
import type { ScriptApi } from "@/lib/scripts/model";
import type {
  ConfigScope,
  FolderNode,
  RequestNode,
  TreeNode,
} from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";
import { createFakeHttpClient } from "./fake-http-client";

vi.mock("@/lib/logging/redact", () => ({
  hasTauriHost: () => false,
  redact: (text: string) => text,
  setLogRedactions: vi.fn(),
}));

type OnTreeChange = (
  tree: TreeNode[],
) => Promise<{ ok: true } | { ok: false; error: string }>;

const FOLDER_CONFIG: ConfigScope = {
  variables: [{ key: "TOKEN", value: "{{process.env.TOKEN}}" }],
};

const makeTree = (): TreeNode[] => {
  const request: RequestNode = {
    kind: "request",
    id: "req-1",
    name: "main",
    method: "GET",
    url: "https://api.example.com/thing",
    body: emptyBody(),
    params: emptyParams(),
    config: { scripts: { post: "/* post */" } },
  };
  const folder: FolderNode = {
    kind: "folder",
    id: "api",
    name: "api",
    config: FOLDER_CONFIG,
    dotenv: "TOKEN=folder-value",
    children: [request],
  };
  return [folder];
};

function Probe() {
  const { saveEnv, saveFolder, sendRequest, setTokenValue, commitRename } =
    useWorkspace();
  return (
    <div>
      <button type="button" onClick={() => saveEnv("R=changed-value")}>
        save root env
      </button>
      <button
        type="button"
        onClick={() => saveFolder("api", FOLDER_CONFIG, "TOKEN=new-folder")}
      >
        save folder env
      </button>
      <button type="button" onClick={() => sendRequest("req-1")}>
        send main
      </button>
      <button
        type="button"
        onClick={() =>
          setTokenValue({ kind: "dotenv", key: "TOKEN" }, "from-popup")
        }
      >
        popup write
      </button>
      <button type="button" onClick={() => commitRename("req-1", "renamed")}>
        rename main
      </button>
    </div>
  );
}

function renderProbe(
  opts: {
    setVarImpl?: (api: ScriptApi) => void;
    onTreeChange?: OnTreeChange;
  } = {},
) {
  const onTreeChange =
    opts.onTreeChange ?? vi.fn<OnTreeChange>().mockResolvedValue({ ok: true });
  return render(
    <WorkspaceProvider
      tree={makeTree()}
      httpClient={createFakeHttpClient()}
      scriptRunner={createFakeScriptRunner(opts.setVarImpl)}
      initialActiveRequestId="req-1"
      initialExpandedIds={["api"]}
      onTreeChange={onTreeChange}
      onEnvChange={vi.fn()}
      envText="R=root-value"
    >
      <Probe />
    </WorkspaceProvider>,
  );
}

const registered = () =>
  [...(vi.mocked(setLogRedactions).mock.lastCall?.[0] ?? [])].sort();

beforeEach(() => {
  vi.mocked(setLogRedactions).mockClear();
});

describe("WorkspaceProvider registers .env values for log masking (AC-006)", () => {
  // AC-006, TC-005 - side-effect-contract
  it("should register the root and folder .env values if the provider mounts", async () => {
    renderProbe();

    await waitFor(() =>
      expect(registered()).toEqual(["folder-value", "root-value"]),
    );
  });

  // AC-006, TC-005 - side-effect-contract
  it("should register the new root value if the Settings Env is saved", async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole("button", { name: /save root env/i }));

    await waitFor(() =>
      expect(registered()).toEqual(["changed-value", "folder-value"]),
    );
  });

  // AC-006, TC-005 - side-effect-contract: the removed value is no longer registered.
  it("should register the new folder value and drop the old one if the folder Env tab is saved", async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole("button", { name: /save folder env/i }));

    await waitFor(() => expect(registered()).toContain("new-folder"));
    expect(registered()).not.toContain("folder-value");
  });

  // AC-006, TC-006 - side-effect-contract
  it("should register the value a post-script setVar writes into the folder .env", async () => {
    const user = userEvent.setup();
    renderProbe({
      setVarImpl: (api) => api.purerequest.setVar("TOKEN", "from-script"),
    });

    await user.click(screen.getByRole("button", { name: /send main/i }));

    await waitFor(() => expect(registered()).toContain("from-script"));
  });

  // AC-006, TC-006 - side-effect-contract
  it("should register the value the token popup writes into the .env", async () => {
    const user = userEvent.setup();
    renderProbe();

    await user.click(screen.getByRole("button", { name: /popup write/i }));

    await waitFor(() => expect(registered()).toContain("from-popup"));
  });
});

describe("WorkspaceProvider skips an equal .env value list (AC-007)", () => {
  // AC-007, TC-007 - side-effect-contract
  it("should not register again if a rename changes the tree but leaves the values equal", async () => {
    const user = userEvent.setup();
    const onTreeChange = vi.fn<OnTreeChange>().mockResolvedValue({ ok: true });
    renderProbe({ onTreeChange });
    await waitFor(() => expect(setLogRedactions).toHaveBeenCalled());
    const before = vi.mocked(setLogRedactions).mock.calls.length;

    await user.click(screen.getByRole("button", { name: /rename main/i }));

    await waitFor(() => expect(onTreeChange).toHaveBeenCalled());
    expect(vi.mocked(setLogRedactions).mock.calls.length).toBe(before);
  });
});
