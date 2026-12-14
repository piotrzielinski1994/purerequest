import { createDeltaUpdateController } from "@pziel/pureui";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  invoke,
}));
vi.mock("@/lib/logging/log", () => ({ log }));

import {
  createUpdateControllerForEnv,
  logUpdate,
} from "@/lib/updater/update-controller-for-env";

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

describe("update controller outside a Tauri host (AC-012)", () => {
  // TC-015, AC-012 - behavior + side-effect-contract: jsdom has no Tauri host, so the noop controller answers and no update command is invoked.
  it("should use the noop controller and invoke no update command if there is no Tauri host", async () => {
    const controller = createUpdateControllerForEnv();

    const update = await controller.check();

    expect(update).toBeNull();
    const updateCommands = invoke.mock.calls
      .map((call) => String(call[0]))
      .filter((command) => command.includes("update"));
    expect(updateCommands).toEqual([]);
  });
});

describe("updater lines (AC-011)", () => {
  // AC-011 - side-effect-contract: the shared delta controller's lines land in the app log under the [update] area.
  it("should write [update] check, install start and install done lines if an update installs", async () => {
    const controller = createDeltaUpdateController({
      check: () => Promise.resolve({ version: "2.0.0" }),
      install: () => Promise.resolve(),
      relaunch: () => Promise.resolve(),
      listenProgress: () => Promise.resolve(() => {}),
      log: logUpdate,
    });

    const update = await controller.check();
    await update?.downloadAndInstall(() => {});

    expect(log.info.mock.calls.map((call) => String(call[0]))).toEqual([
      "[update] check available=true version=2.0.0",
      "[update] install start version=2.0.0",
      "[update] install done version=2.0.0",
    ]);
    expect(log.error).not.toHaveBeenCalled();
  });

  // AC-011, TC-027 - side-effect-contract: a failed install writes an [update] error line with the reason; the failure still reaches the caller.
  it("should write an [update] error line with the reason and still reject if the install fails", async () => {
    const controller = createDeltaUpdateController({
      check: () => Promise.resolve({ version: "1.2.3" }),
      install: () => Promise.reject(new Error("network down")),
      relaunch: () => Promise.resolve(),
      listenProgress: () => Promise.resolve(() => {}),
      log: logUpdate,
    });

    const update = await controller.check();

    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "network down",
    );
    expect(log.error).toHaveBeenCalledWith(
      '[update] install failed version=1.2.3 error="network down"',
    );
  });
});
