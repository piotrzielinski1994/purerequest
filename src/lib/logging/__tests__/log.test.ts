import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown };

async function loadLog() {
  vi.resetModules();
  const module = await import("@/lib/logging/log");
  return module.log;
}

function setBridge(present: boolean) {
  const target = window as TauriWindow;
  if (present) {
    target.__TAURI_INTERNALS__ = {};
    return;
  }
  delete target.__TAURI_INTERNALS__;
}

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(undefined);
});

afterEach(() => {
  setBridge(false);
  vi.restoreAllMocks();
});

describe("log facade with the Tauri bridge (AC-001, AC-016)", () => {
  // AC-001, TC-001 - side-effect-contract: one info line goes to the native log.
  it("should write one info line to the native log if the bridge is present", async () => {
    setBridge(true);
    const log = await loadLog();

    log.info("[tree] created name=a");

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("log_message", {
      level: "info",
      message: "[tree] created name=a",
    });
  });

  // AC-001, TC-002 - side-effect-contract: error goes out at error, no other level.
  it("should write the line at error level only if log.error is called with the bridge present", async () => {
    setBridge(true);
    const log = await loadLog();

    log.error("[http] send failed reason=x");

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("log_message", {
      level: "error",
      message: "[http] send failed reason=x",
    });
  });

  // AC-016 - side-effect-contract: debug lines are forwarded, not dropped.
  it("should forward a debug line to the native log if the bridge is present", async () => {
    setBridge(true);
    const log = await loadLog();

    log.debug("[app] probe");

    expect(invoke).toHaveBeenCalledWith("log_message", {
      level: "debug",
      message: "[app] probe",
    });
  });

  // R12 AC-014, TC-016 - side-effect-contract: trace keeps its own level on the native log.
  it("should send a trace line at trace level to the native log if the bridge is present", async () => {
    setBridge(true);
    const log = await loadLog();

    log.trace("x");

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("log_message", {
      level: "trace",
      message: "x",
    });
  });
});

describe("log facade without a Tauri host (AC-002)", () => {
  // AC-002, TC-004 - side-effect-contract: falls back to the browser console.
  it("should write to console.info and not the native log if no bridge is present", async () => {
    setBridge(false);
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const log = await loadLog();

    expect(() => log.info("[tabs] closed count=2")).not.toThrow();

    expect(info).toHaveBeenCalledWith("[tabs] closed count=2");
    expect(invoke).not.toHaveBeenCalled();
  });

  // AC-002, TC-005 - side-effect-contract: trace maps to console.debug.
  it("should write a trace line to console.debug and not console.trace if no bridge is present", async () => {
    setBridge(false);
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    const trace = vi.spyOn(console, "trace").mockImplementation(() => {});
    const log = await loadLog();

    log.trace("x");

    expect(debug).toHaveBeenCalledWith("x");
    expect(trace).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("log facade transport failures (AC-003)", () => {
  // AC-003, TC-006 - behavior: a rejected write returns normally, no unhandled rejection.
  it("should return normally without an unhandled rejection if the native write rejects", async () => {
    setBridge(true);
    invoke.mockImplementation(() => Promise.reject(new Error("plugin down")));
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      const log = await loadLog();

      expect(() => log.warn("x")).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(invoke).toHaveBeenCalledWith("log_message", {
        level: "warn",
        message: "x",
      });
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  // AC-003, TC-007 - behavior: a synchronous throw from the transport is swallowed.
  it("should not throw if the native write throws synchronously", async () => {
    setBridge(true);
    invoke.mockImplementation(() => {
      throw new Error("plugin exploded");
    });
    const log = await loadLog();

    expect(() => log.info("x")).not.toThrow();
    expect(invoke).toHaveBeenCalledWith("log_message", {
      level: "info",
      message: "x",
    });
  });
});
