import { afterEach, describe, expect, it, vi } from "vitest";
import { createLogStreamForEnv } from "@/lib/logging/log-stream-for-env";

const host = vi.hoisted(() => ({ tauri: false }));
const invoke = vi.hoisted(() =>
  vi.fn(async (_command: string, _args?: unknown): Promise<unknown> => []),
);
const attachLogger = vi.hoisted(() =>
  vi.fn(async (_onRecord: unknown) => () => {}),
);

vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  isTauri: () => host.tauri,
  invoke,
}));

vi.mock("@tauri-apps/plugin-log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/plugin-log")>()),
  attachLogger,
}));

const HISTORY = {
  message:
    "[2026-12-16][10:00:00][purerequest_lib::logging][ERROR] purerequest history line",
  level: 5,
};

function readLaunchLogCalls(): number {
  return invoke.mock.calls.filter(([command]) => command === "read_launch_log")
    .length;
}

async function flush() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  host.tauri = false;
  invoke.mockClear();
  attachLogger.mockClear();
});

describe("log stream for env (F9 AC-014)", () => {
  // side-effect-contract: TC-015 - the history comes from the read_launch_log command
  it("should read the launch log once through read_launch_log and deliver its records if subscribed in the Tauri host", async () => {
    host.tauri = true;
    invoke.mockImplementation(async (command: string) =>
      command === "read_launch_log" ? [HISTORY] : undefined,
    );
    const onLine = vi.fn();

    await createLogStreamForEnv().subscribe(onLine);
    await flush();

    expect(readLaunchLogCalls()).toBe(1);
    expect(onLine).toHaveBeenCalledWith(HISTORY.message, HISTORY.level);
  });

  // side-effect-contract: TC-015 - the browser/jsdom pick never calls the command
  it("should never call read_launch_log and deliver nothing if there is no Tauri host", async () => {
    host.tauri = false;
    const onLine = vi.fn();

    await createLogStreamForEnv().subscribe(onLine);
    await flush();

    expect(readLaunchLogCalls()).toBe(0);
    expect(onLine).not.toHaveBeenCalled();
  });
});
