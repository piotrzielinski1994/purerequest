import type { UpdateController } from "@pziel/pureui";
import { beforeEach, describe, expect, it, vi } from "vitest";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

import { withUpdateLogging } from "@/lib/updater/update-logging";

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

describe("updater log lines (AC-011)", () => {
  // AC-011, TC-027 - side-effect-contract: a failed download writes an [update] error line with the reason; the failure still reaches the caller.
  it("should write an [update] error line with the reason and still reject if the update download fails", async () => {
    const controller: UpdateController = {
      check: () =>
        Promise.resolve({
          version: "1.2.3",
          downloadAndInstall: () => Promise.reject(new Error("network down")),
          relaunch: () => Promise.resolve(),
        }),
    };

    const update = await withUpdateLogging(controller).check();

    expect(update?.version).toBe("1.2.3");
    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "network down",
    );
    const errors = log.error.mock.calls.map((call) => String(call[0]));
    expect(
      errors.some(
        (line) => line.startsWith("[update]") && line.includes("network down"),
      ),
    ).toBe(true);
  });
});
