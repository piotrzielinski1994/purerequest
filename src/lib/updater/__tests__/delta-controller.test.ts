import { beforeEach, describe, expect, it, vi } from "vitest";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

import {
  createDeltaUpdateController,
  type DeltaUpdateDeps,
  type UpdateProgress,
} from "@/lib/updater/delta-controller";

function progressBus() {
  const listeners = new Set<(p: UpdateProgress) => void>();
  return {
    listen: (onProgress: (p: UpdateProgress) => void) => {
      listeners.add(onProgress);
      return Promise.resolve(() => {
        listeners.delete(onProgress);
      });
    },
    emit: (p: UpdateProgress) => {
      for (const listener of listeners) {
        listener(p);
      }
    },
    size: () => listeners.size,
  };
}

function deps(overrides: Partial<DeltaUpdateDeps>): DeltaUpdateDeps {
  return {
    check: () => Promise.resolve({ version: "0.1.4" }),
    install: () => Promise.resolve(),
    relaunch: () => Promise.resolve(),
    listenProgress: progressBus().listen,
    ...overrides,
  };
}

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

describe("delta update controller progress (AC-010)", () => {
  // TC-013, AC-010 - behavior: percent is a whole number from the running download, clamped to 100, 0 while the total is unknown.
  it("should report 25, 100 and 0 percent if progress is 50 of 200, 250 of 200 and 10 of unknown", async () => {
    const bus = progressBus();
    const controller = createDeltaUpdateController(
      deps({
        listenProgress: bus.listen,
        install: async () => {
          bus.emit({ downloaded: 50, total: 200 });
          bus.emit({ downloaded: 250, total: 200 });
          bus.emit({ downloaded: 10, total: null });
        },
      }),
    );

    const update = await controller.check();
    const seen: number[] = [];
    await update?.downloadAndInstall((pct) => seen.push(pct));

    expect(update?.version).toBe("0.1.4");
    expect(seen).toEqual([25, 100, 0]);
  });

  // TC-013, AC-010 - behavior: no progress listener stays registered once the install settles, whether it resolves or rejects.
  it("should leave no progress listener if install resolves or rejects", async () => {
    const bus = progressBus();
    let fail = false;
    const controller = createDeltaUpdateController(
      deps({
        listenProgress: bus.listen,
        install: async () => {
          bus.emit({ downloaded: 1, total: 2 });
          if (fail) {
            throw new Error("installer failed");
          }
        },
      }),
    );
    const seen: number[] = [];

    const update = await controller.check();
    await update?.downloadAndInstall((pct) => seen.push(pct));
    const afterResolve = bus.size();
    fail = true;
    await expect(
      update?.downloadAndInstall((pct) => seen.push(pct)),
    ).rejects.toThrow("installer failed");
    const afterReject = bus.size();

    expect(seen).toEqual([50, 50]);
    expect(afterResolve).toBe(0);
    expect(afterReject).toBe(0);
  });
});

describe("delta update controller concurrency (AC-011)", () => {
  // TC-014, AC-011 - behavior + side-effect-contract: a second install while one runs is rejected with one [update] warn line and starts no second download.
  it("should reject the second install with update already in progress if one is still running", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const install = vi.fn(() => gate);
    const controller = createDeltaUpdateController(deps({ install }));
    const fromToast = await controller.check();
    const fromSettings = await controller.check();

    const first = fromToast?.downloadAndInstall(() => {});
    const second = fromSettings?.downloadAndInstall(() => {});

    await expect(second).rejects.toThrow("update already in progress");
    release();
    await first;
    expect(install).toHaveBeenCalledTimes(1);
    const warnings = log.warn.mock.calls
      .map((call) => String(call[0]))
      .filter((line) => line.startsWith("[update]"));
    expect(warnings).toHaveLength(1);
  });
});
