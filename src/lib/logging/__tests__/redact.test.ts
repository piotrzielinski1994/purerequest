import { invoke } from "@tauri-apps/api/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { log, logError } from "@/lib/logging/log";
import { redact, setLogRedactions } from "@/lib/logging/redact";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

const mockedInvoke = vi.mocked(invoke);

type HostWindow = Window & { __TAURI_INTERNALS__?: unknown };

beforeEach(() => {
  mockedInvoke.mockReset();
  mockedInvoke.mockResolvedValue(undefined);
});

afterEach(() => {
  setLogRedactions([]);
  delete (window as HostWindow).__TAURI_INTERNALS__;
  vi.restoreAllMocks();
});

describe("log redactions (AC-001, AC-002)", () => {
  // AC-001, AC-002, TC-001 - behavior
  it("should mask every registered value of 4+ characters as *** longest first and keep shorter values if a logError line holds them", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    setLogRedactions(["s3cr", "s3cr3t-long", "abc"]);

    logError(
      "[http] send failed",
      new Error('bad "s3cr3t-long" near s3cr and abc'),
    );

    expect(error).toHaveBeenCalledWith(
      '[http] send failed: Error: bad "***" near *** and abc',
    );
  });
});

describe("log redactions host bridge (AC-001, AC-003)", () => {
  // AC-001, AC-003, TC-002 - side-effect-contract
  it("should send the distinct 4+ character values to set_log_redactions once and mask the log_message line if a Tauri host is present", () => {
    (window as HostWindow).__TAURI_INTERNALS__ = {};

    setLogRedactions(["pa55word", "ab", "pa55word", ""]);
    log.warn("[http] send failed reason=pa55word");

    expect(mockedInvoke.mock.calls).toEqual([
      ["set_log_redactions", { values: ["pa55word"] }],
      [
        "log_message",
        { level: "warn", message: "[http] send failed reason=***" },
      ],
    ]);
  });

  // AC-003, TC-003 - behavior
  it("should swallow the rejection and still mask locally if set_log_redactions rejects", async () => {
    (window as HostWindow).__TAURI_INTERNALS__ = {};
    mockedInvoke.mockRejectedValueOnce(new Error("bridge down"));
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      expect(() => setLogRedactions(["pa55word"])).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(unhandled).toEqual([]);
      expect(redact("pa55word")).toBe("***");
      expect(mockedInvoke.mock.calls).toEqual([
        ["set_log_redactions", { values: ["pa55word"] }],
      ]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  // AC-003, TC-003 - behavior
  it("should not throw and still mask locally if set_log_redactions throws synchronously", () => {
    (window as HostWindow).__TAURI_INTERNALS__ = {};
    mockedInvoke.mockImplementationOnce(() => {
      throw new Error("bridge exploded");
    });

    expect(() => setLogRedactions(["pa55word"])).not.toThrow();

    expect(redact("pa55word")).toBe("***");
    expect(mockedInvoke.mock.calls).toEqual([
      ["set_log_redactions", { values: ["pa55word"] }],
    ]);
  });

  // AC-003, TC-003 - side-effect-contract
  it("should not invoke the host and still mask locally if no Tauri host is present", () => {
    setLogRedactions(["pa55word"]);

    expect(mockedInvoke).not.toHaveBeenCalled();
    expect(redact("pa55word")).toBe("***");
  });
});
