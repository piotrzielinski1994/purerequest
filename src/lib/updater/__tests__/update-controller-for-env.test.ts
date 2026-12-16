import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const host = vi.hoisted(() => ({ tauri: false }));
const invoke = vi.hoisted(() => vi.fn());
const listen = vi.hoisted(() => vi.fn());
const relaunch = vi.hoisted(() => vi.fn());
const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  isTauri: () => host.tauri,
  invoke,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch }));
vi.mock("@/lib/logging/log", () => ({ log }));

import { createUpdateControllerForEnv } from "@/lib/updater/update-controller-for-env";

function hostWith(install: () => Promise<unknown>) {
  host.tauri = true;
  invoke.mockImplementation((command: string) =>
    command === "update_install"
      ? install()
      : Promise.resolve(
          command === "update_check" ? { version: "0.1.4" } : undefined,
        ),
  );
  listen.mockResolvedValue(() => {});
  relaunch.mockResolvedValue(undefined);
}

function infoLines(): string[] {
  return log.info.mock.calls.map((call) => String(call[0]));
}

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
  invoke.mockReset();
  listen.mockReset();
  relaunch.mockReset();
  host.tauri = false;
});

describe("update controller outside a Tauri host (AC-012)", () => {
  // TC-011, AC-011, AC-012 - behavior + side-effect-contract: no host -> noop controller, no update command, one [update] pick line.
  it("should use the noop controller, invoke no update command and write the [update] no_tauri_host pick line if there is no Tauri host", async () => {
    const controller = createUpdateControllerForEnv();

    const update = await controller.check();

    expect(update).toBeNull();
    const updateCommands = invoke.mock.calls
      .map((call) => String(call[0]))
      .filter((command) => command.includes("update"));
    expect(updateCommands).toEqual([]);
    expect(infoLines()).toEqual([
      "[update] controller=noop reason=no_tauri_host",
    ]);
  });
});

describe("updater lines (AC-011)", () => {
  // TC-013, AC-011, AC-012 - side-effect-contract: the [update] delta pick line, then the unchanged [update] lines.
  it("should write the [update] delta pick line, then check, install start, install done and relaunch lines if an update installs and relaunches", async () => {
    hostWith(() => Promise.resolve(undefined));
    const controller = createUpdateControllerForEnv();

    const update = await controller.check();
    await update?.downloadAndInstall(() => {});
    await update?.relaunch();

    expect(infoLines()).toEqual([
      "[update] controller=delta",
      "[update] check available=true version=0.1.4",
      "[update] install start version=0.1.4",
      "[update] install done version=0.1.4",
      "[update] relaunch version=0.1.4",
    ]);
    expect(relaunch).toHaveBeenCalledTimes(1);
    expect(log.error).not.toHaveBeenCalled();
  });

  // TC-013, AC-011, AC-012 - behavior + side-effect-contract: a failed install rejects and writes one [update] error line.
  it("should write the [update] delta pick line and one [update] install failed error line and still reject if the install fails", async () => {
    hostWith(() => Promise.reject(new Error("network down")));
    const controller = createUpdateControllerForEnv();

    const update = await controller.check();

    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "network down",
    );
    expect(infoLines()).toEqual([
      "[update] controller=delta",
      "[update] check available=true version=0.1.4",
      "[update] install start version=0.1.4",
    ]);
    expect(log.error.mock.calls).toEqual([
      ['[update] install failed version=0.1.4 error="network down"'],
    ]);
  });
});

describe("update controller for env source and docs (R13)", () => {
  // TC-010, AC-010 - structure: the app module is one createTauriUpdateController call, none of the old glue.
  it("should hold one createTauriUpdateController call and none of the old update glue if pureui owns the controller", () => {
    const source = readFileSync(
      "src/lib/updater/update-controller-for-env.ts",
      "utf8",
    );

    expect(source.match(/createTauriUpdateController\(/g) ?? []).toHaveLength(
      1,
    );
    expect(source).not.toMatch(
      /createDeltaUpdateController|createNoopUpdateController|update_check|update_install|update-progress|logUpdate|isTauri\(\)/,
    );
  });

  // TC-017, AC-015 - behavior: the Updater doc names the pureui factory as the noop/delta pick.
  it("should name createTauriUpdateController in the Updater section if CLAUDE.md is read", () => {
    const claude = readFileSync("CLAUDE.md", "utf8");
    const start = claude.indexOf("## Updater");
    const rest = claude.slice(start + 3);
    const end = rest.indexOf("\n## ");
    const section = end === -1 ? rest : rest.slice(0, end);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(section).toContain("createTauriUpdateController");
    expect(section).not.toContain("logUpdate");
  });
});
