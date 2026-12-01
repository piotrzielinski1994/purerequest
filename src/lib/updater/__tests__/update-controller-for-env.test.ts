import { describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  invoke,
}));

import { createUpdateControllerForEnv } from "@/lib/updater/update-controller-for-env";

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
