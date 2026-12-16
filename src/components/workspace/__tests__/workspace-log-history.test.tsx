import { createPluginLogStream, type LogStream } from "@pziel/pureui";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Console } from "@/components/workspace/console";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { WorkspaceLoader } from "@/components/workspace/workspace-loader";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { serialize } from "@/lib/workspace/disk-format";
import { createInMemoryWorkspaceFs } from "@/lib/workspace/in-memory-fs";
import type { TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";
import { fixtureTree } from "./fixtures";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

type LogRecord = { message: string; level: number };

const LEVEL_TOKEN: Record<number, string> = {
  1: "TRACE",
  2: "DEBUG",
  3: "INFO",
  4: "WARN",
  5: "ERROR",
};

function fileLine(message: string, level: number): string {
  return `[2026-12-16][10:00:00][purerequest_lib::logging][${LEVEL_TOKEN[level]}] ${message}`;
}

const HISTORY_STARTING: LogRecord = {
  message: fileLine(
    "purerequest starting (log file purerequest-20261216100000.log)",
    3,
  ),
  level: 3,
};
const HISTORY_FAILED: LogRecord = {
  message: fileLine("[http] GET https://api/x failed error=offline", 5),
  level: 5,
};
const LIVE_LINE: LogRecord = {
  message: fileLine("[tabs] open request=r1", 3),
  level: 3,
};

// Stands in for the native launch log: the records already in the file are read back through the
// real pureui stream, and every later write lands in the file and comes back live on the stream.
function createLaunchLog(initial: LogRecord[]) {
  const file = [...initial];
  const listeners = new Set<(record: LogRecord) => void>();
  const readHistory = vi.fn(async () => file.map((record) => ({ ...record })));
  const attachLogger = async (onRecord: (record: LogRecord) => void) => {
    listeners.add(onRecord);
    return () => {
      listeners.delete(onRecord);
    };
  };
  const write = (message: string, level: number) => {
    const record = { message: fileLine(message, level), level };
    file.push(record);
    setTimeout(() => {
      for (const listener of listeners) {
        listener(record);
      }
    }, 0);
  };
  return {
    stream: createPluginLogStream(attachLogger, readHistory),
    readHistory,
    write,
  };
}

function historyStream() {
  const readHistory = vi.fn(async () => [HISTORY_STARTING, HISTORY_FAILED]);
  const attachLogger = async (onRecord: (record: LogRecord) => void) => {
    setTimeout(() => onRecord(LIVE_LINE), 0);
    return () => {};
  };
  return {
    stream: createPluginLogStream(attachLogger, readHistory),
    readHistory,
  };
}

function logRowTexts(): string[] {
  const list = screen.queryByRole("list", { name: "Application logs" });
  return list
    ? within(list)
        .queryAllByRole("listitem")
        .map((item) => item.textContent ?? "")
    : [];
}

function historyRowKinds(): string[] {
  return logRowTexts().map((text) =>
    text.includes("purerequest starting")
      ? "starting"
      : text.includes("[http] GET https://api/x failed")
        ? "failed"
        : text.includes("[tabs] open request=r1")
          ? "live"
          : "other",
  );
}

function workspaceRowKinds(): string[] {
  return logRowTexts()
    .map((text) =>
      text.includes("purerequest starting")
        ? "starting"
        : text.includes("[workspace] loading /ws/demo")
          ? "loading"
          : text.includes("[workspace] loaded /ws/demo")
            ? "loaded"
            : "other",
    )
    .filter((kind) => kind !== "other");
}

async function settle() {
  await act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  });
}

function historyConsole(stream: LogStream, workspaceKey: string) {
  return (
    <WorkspaceProvider
      key={workspaceKey}
      tree={fixtureTree}
      initialExpandedIds={[]}
      logStream={stream}
    >
      <Console />
    </WorkspaceProvider>
  );
}

const sampleTree: TreeNode[] = [
  {
    kind: "folder",
    id: "pending",
    name: "Billing",
    config: {},
    children: [
      {
        kind: "request",
        id: "pending",
        name: "List Invoices",
        method: "GET",
        url: "https://api/invoices",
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

describe("Logs tab launch log history (F9 AC-015, AC-016)", () => {
  // behavior: TC-016
  it("should show the launch log records oldest first with the error badge, then the live line, each once if the provider subscribes after they were written", async () => {
    const user = userEvent.setup();
    const { stream } = historyStream();
    render(historyConsole(stream, "/ws/a"));
    await user.click(screen.getByRole("button", { name: /^Logs/ }));

    await waitFor(() =>
      expect(historyRowKinds()).toEqual(["starting", "failed", "live"]),
    );
    await settle();

    expect(historyRowKinds()).toEqual(["starting", "failed", "live"]);
    const failedRow = screen
      .getAllByRole("listitem")
      .find((item) => item.textContent?.includes("failed error=offline"));
    expect(
      within(failedRow as HTMLElement).getByText(/^error$/i),
    ).toBeInTheDocument();
  });

  // behavior: TC-017
  it("should stay empty after Clear while mounted and show the whole launch log again if the provider remounts", async () => {
    const user = userEvent.setup();
    const { stream, readHistory } = historyStream();
    const view = render(historyConsole(stream, "/ws/a"));
    await user.click(screen.getByRole("button", { name: /^Logs/ }));
    await waitFor(() =>
      expect(historyRowKinds()).toEqual(["starting", "failed", "live"]),
    );

    await user.click(screen.getByRole("button", { name: "Clear logs" }));
    await settle();

    expect(logRowTexts()).toEqual([]);
    expect(readHistory).toHaveBeenCalledTimes(1);

    view.rerender(historyConsole(stream, "/ws/b"));
    await user.click(screen.getByRole("button", { name: /^Logs/ }));

    await waitFor(() =>
      expect(historyRowKinds().slice(0, 2)).toEqual(["starting", "failed"]),
    );
    expect(readHistory).toHaveBeenCalledTimes(2);
  });
});

describe("Logs tab workspace loader lines (F9 AC-017)", () => {
  // behavior: TC-018
  it("should show the starting line, then each [workspace] loading and loaded line once in file order if the native stream replays the launch log", async () => {
    const user = userEvent.setup();
    const launchLog = createLaunchLog([HISTORY_STARTING]);
    log.debug.mockImplementation((message: unknown) =>
      launchLog.write(String(message), 2),
    );
    log.info.mockImplementation((message: unknown) =>
      launchLog.write(String(message), 3),
    );
    log.warn.mockImplementation((message: unknown) =>
      launchLog.write(String(message), 4),
    );
    log.error.mockImplementation((message: unknown) =>
      launchLog.write(String(message), 5),
    );
    render(
      <SettingsProvider
        store={createInMemorySettingsStore({
          ...DEFAULT_SETTINGS,
          configPaths: { workspace: "/ws/demo" },
        })}
      >
        <WorkspaceLoader
          fs={createInMemoryWorkspaceFs({
            "/ws/demo": serialize(sampleTree, "Demo"),
          })}
          logStream={launchLog.stream}
        />
      </SettingsProvider>,
    );

    expect(await screen.findByText("Billing")).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /^Logs/ }));

    await waitFor(() =>
      expect(workspaceRowKinds()).toEqual(["starting", "loading", "loaded"]),
    );
    await settle();

    expect(workspaceRowKinds()).toEqual(["starting", "loading", "loaded"]);
  });
});
