import { beforeEach, describe, expect, it, vi } from "vitest";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

vi.mock("@tauri-apps/plugin-store", () => ({
  LazyStore: class {
    get = vi.fn(() => Promise.resolve(undefined));
    set = vi.fn((key: string) =>
      key === "shortcuts"
        ? Promise.reject(new Error("disk full"))
        : Promise.resolve(),
    );
    save = vi.fn(() => Promise.resolve());
    delete = vi.fn(() => Promise.resolve(true));
  },
}));

import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { createTauriSettingsStore } from "@/lib/settings/tauri-store";

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

describe("createTauriSettingsStore persist failure log line (AC-010)", () => {
  // AC-010, TC-025 - side-effect-contract: one [settings] warn line names the failed key.
  it("should write one [settings] warn line naming the key if the store set rejects", async () => {
    const store = createTauriSettingsStore();

    await expect(store.save(DEFAULT_SETTINGS)).resolves.toBeUndefined();

    const warnings = log.warn.mock.calls.map((call) => String(call[0]));
    expect(warnings).toHaveLength(1);
    expect(warnings[0].startsWith("[settings]")).toBe(true);
    expect(warnings[0]).toContain("shortcuts");
  });
});
