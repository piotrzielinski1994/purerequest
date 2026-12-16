import type { FolderPicker } from "@pziel/pureui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WorkspaceLoader } from "@/components/workspace/workspace-loader";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { serialize } from "@/lib/workspace/disk-format";
import { createInMemoryWorkspaceFs } from "@/lib/workspace/in-memory-fs";
import type { TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";
import { createFileLogStream } from "@/test/file-log-stream";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

const messages = (level: keyof typeof log): string[] =>
  log[level].mock.calls.map((call) => String(call[0]));

const pickedTree: TreeNode[] = [
  {
    kind: "folder",
    id: "picked-folder",
    name: "PickedCollection",
    config: {},
    children: [
      {
        kind: "request",
        id: "picked-req",
        name: "Picked Request",
        method: "GET",
        url: "https://api/picked",
        body: emptyBody(),
        params: emptyParams(),
        config: {},
      },
    ],
  },
];

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

describe("workspace log lines (AC-009)", () => {
  // AC-009, TC-022 - side-effect-contract: the picked path reaches the log file, and the loader line shows once in the Logs tab.
  it("should log the selected workspace path and show the loaded line once in the Logs tab if the picker returns a folder", async () => {
    const user = userEvent.setup();
    const { stream, write } = createFileLogStream();
    log.debug.mockImplementation((message: unknown) =>
      write(`[12:00:00][DEBUG] ${String(message)}`, 2),
    );
    log.info.mockImplementation((message: unknown) =>
      write(`[12:00:00][INFO] ${String(message)}`, 3),
    );
    log.warn.mockImplementation((message: unknown) =>
      write(`[12:00:00][WARN] ${String(message)}`, 4),
    );
    log.error.mockImplementation((message: unknown) =>
      write(`[12:00:00][ERROR] ${String(message)}`, 5),
    );
    const picker: FolderPicker = { pick: () => Promise.resolve("C:/ws") };
    const fs = createInMemoryWorkspaceFs({
      "C:/ws": serialize(pickedTree, "Picked"),
    });
    render(
      <SettingsProvider
        store={createInMemorySettingsStore({ ...DEFAULT_SETTINGS })}
      >
        <WorkspaceLoader fs={fs} picker={picker} logStream={stream} />
      </SettingsProvider>,
    );
    await screen.findByText(/no workspace/i);

    await user.keyboard("{Control>}o{/Control}");

    expect(await screen.findByText("PickedCollection")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        messages("info").some(
          (line) =>
            line.startsWith("[workspace] selected workspace") &&
            line.includes("C:/ws"),
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(
        messages("info").some(
          (line) =>
            line.startsWith("[workspace] loaded") && line.includes("C:/ws"),
        ),
      ).toBe(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    await user.click(await screen.findByRole("button", { name: /Logs/ }));
    const logsList = await screen.findByRole("list", {
      name: /Application logs/,
    });
    const loadedLines = within(logsList)
      .getAllByRole("listitem")
      .filter((item) => /loaded C:\/ws/.test(item.textContent ?? ""));
    expect(loadedLines).toHaveLength(1);
  });
});
