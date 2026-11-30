import type { UpdateController } from "@pziel/pureui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { openContextMenuOnKey } from "@/components/workspace/tree-nav";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { withUpdateLogging } from "@/lib/updater/update-logging";
import { createFakeHttpClient } from "./fake-http-client";
import { fixtureTree } from "./fixtures";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

const infoLines = (): string[] =>
  log.info.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

function DetailProbe() {
  const {
    newFolder,
    duplicateNode,
    moveNode,
    setActiveRequest,
    sendRequest,
    openCurlImport,
    closeCurlImport,
  } = useWorkspace();
  return (
    <div>
      <button type="button" onClick={() => newFolder()}>
        new folder
      </button>
      <button type="button" onClick={() => duplicateNode("req-profile")}>
        duplicate profile
      </button>
      <button
        type="button"
        onClick={() =>
          moveNode("req-session", { parentId: "folder-users", index: 0 })
        }
      >
        move session
      </button>
      <button type="button" onClick={() => setActiveRequest("req-profile")}>
        activate profile
      </button>
      <button type="button" onClick={() => sendRequest("req-session")}>
        send session
      </button>
      <button type="button" onClick={() => openCurlImport()}>
        open curl
      </button>
      <button type="button" onClick={() => closeCurlImport()}>
        close curl
      </button>
    </div>
  );
}

function renderProbe() {
  return render(
    <WorkspaceProvider
      tree={fixtureTree}
      consoleLines={[]}
      initialExpandedIds={["folder-auth", "folder-users"]}
      initialOpenRequestIds={["req-session", "req-profile"]}
      initialActiveRequestId="req-session"
      httpClient={createFakeHttpClient()}
      onTreeChange={() => Promise.resolve({ ok: true })}
    >
      <DetailProbe />
    </WorkspaceProvider>,
  );
}

const clickAndFind = async (
  button: RegExp,
  match: (line: string) => boolean,
) => {
  const user = userEvent.setup();
  renderProbe();
  await user.click(screen.getByRole("button", { name: button }));
  await waitFor(() => {
    expect(infoLines().some(match)).toBe(true);
  });
};

describe("tree and tab lines name the node (AC-005, AC-006)", () => {
  it("should name the new folder and its parent if a folder is created", async () => {
    await clickAndFind(
      /new folder/i,
      (line) =>
        line.startsWith("[tree] new folder") &&
        line.includes('name="New Folder"') &&
        line.includes("parent="),
    );
  });

  it("should name the duplicated node if a request is duplicated", async () => {
    await clickAndFind(
      /duplicate profile/i,
      (line) =>
        line.startsWith("[tree] duplicated") && line.includes('name="profile"'),
    );
  });

  it("should name the moved node and the new parent if a request is moved", async () => {
    await clickAndFind(
      /move session/i,
      (line) =>
        line.startsWith("[tree] moved") &&
        line.includes('name="session"') &&
        line.includes('parent="Users"'),
    );
  });

  it("should name the request if a tab is activated", async () => {
    await clickAndFind(
      /activate profile/i,
      (line) =>
        line.startsWith("[tabs] activate") && line.includes('name="profile"'),
    );
  });
});

describe("send start line carries the HTTP version (AC-007)", () => {
  it("should write the method, name and version if a send starts", async () => {
    await clickAndFind(
      /send session/i,
      (line) =>
        line.startsWith("[http] send") &&
        line.includes("method=DELETE") &&
        line.includes('name="session"') &&
        line.includes("version="),
    );
  });
});

describe("curl import lines (AC-008)", () => {
  it("should write a start line if the curl import dialog opens", async () => {
    await clickAndFind(
      /open curl/i,
      (line) => line === "[import] start kind=curl",
    );
  });

  it("should write a cancelled line if the curl import dialog is dismissed", async () => {
    await clickAndFind(
      /close curl/i,
      (line) => line === "[import] cancelled kind=curl",
    );
  });
});

describe("context menu line (AC-010)", () => {
  it("should write a [layout] line if the context menu key opens a menu", () => {
    render(
      <button
        type="button"
        onKeyDown={(event) => {
          openContextMenuOnKey(event, ["Shift+F10"]);
        }}
      >
        row
      </button>,
    );

    fireEvent.keyDown(screen.getByRole("button", { name: "row" }), {
      key: "ContextMenu",
    });

    expect(infoLines()).toContain("[layout] open context menu");
  });
});

describe("updater lines (AC-011)", () => {
  it("should write available, download start and no error lines if an update installs", async () => {
    const controller: UpdateController = {
      check: () =>
        Promise.resolve({
          version: "2.0.0",
          downloadAndInstall: () => Promise.resolve(),
          relaunch: () => Promise.resolve(),
        }),
    };

    const update = await withUpdateLogging(controller).check();
    await update?.downloadAndInstall(() => {});

    expect(infoLines()).toEqual(
      expect.arrayContaining([
        "[update] available version=2.0.0",
        "[update] download start version=2.0.0",
      ]),
    );
    expect(log.error).not.toHaveBeenCalled();
  });
});
