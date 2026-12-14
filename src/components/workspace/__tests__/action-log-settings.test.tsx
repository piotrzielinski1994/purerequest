import { type WindowController, WindowFullscreenSync } from "@pziel/pureui";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider, useSettings } from "@/lib/settings/settings-context";
import type { TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

const allMessages = (): string[] =>
  Object.values(log).flatMap((fn) =>
    fn.mock.calls.map((call) => String(call[0])),
  );

const resetLog = () => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
};

beforeEach(() => {
  resetLog();
});

function ShortcutProbe() {
  const { replaceShortcut } = useSettings();
  return (
    <button
      type="button"
      onClick={() =>
        replaceShortcut("send-request", "Mod+Enter", "Mod+Shift+Enter")
      }
    >
      rebind send
    </button>
  );
}

const envTree: TreeNode[] = [
  {
    kind: "folder",
    id: "root",
    name: "Root",
    config: {
      environments: [
        {
          name: "local",
          variables: [{ key: "apiKey", value: "local-secret-value" }],
        },
        {
          name: "prod",
          variables: [{ key: "apiKey", value: "prod-secret-value" }],
        },
      ],
    },
    children: [
      {
        kind: "request",
        id: "req",
        name: "Req",
        method: "GET",
        url: "https://api.example.com/get",
        body: emptyBody(),
        params: emptyParams(),
        config: {},
      },
    ],
  },
];

function EnvProbe() {
  const { setActiveEnvironment, activeEnvironment } = useWorkspace();
  return (
    <div>
      <span data-testid="active-env">{activeEnvironment ?? "none"}</span>
      <button type="button" onClick={() => setActiveEnvironment("prod")}>
        use prod
      </button>
    </div>
  );
}

function createFakeWindowController() {
  let listener: ((fullscreen: boolean) => void) | null = null;
  const controller: WindowController = {
    isFullscreen: () => Promise.resolve(false),
    setFullscreen: () => Promise.resolve(),
    onFullscreenChange: (next) => {
      listener = next;
      return Promise.resolve(() => {
        listener = null;
      });
    },
  };
  return {
    controller,
    emit: (fullscreen: boolean) => listener?.(fullscreen),
    isSubscribed: () => listener !== null,
  };
}

describe("settings and layout log lines (AC-010)", () => {
  // AC-010, TC-023 - side-effect-contract: a rebind names the action id and the new binding.
  it("should write a [shortcuts] line with action=send-request and the new binding if send-request is rebound", async () => {
    const user = userEvent.setup();
    render(
      <SettingsProvider
        store={createInMemorySettingsStore({
          ...DEFAULT_SETTINGS,
          shortcuts: {},
        })}
      >
        <ShortcutProbe />
      </SettingsProvider>,
    );
    const button = await screen.findByRole("button", { name: /rebind send/i });
    resetLog();

    await user.click(button);

    await waitFor(() => {
      expect(
        allMessages().some(
          (line) =>
            line.startsWith("[shortcuts]") &&
            line.includes("action=send-request") &&
            line.includes("Shift+Enter"),
        ),
      ).toBe(true);
    });
  });

  // AC-010, AC-014, TC-024 - side-effect-contract: env selection names the env, never its values.
  it("should write an [env] line with name=prod and no variable values if the prod environment is selected", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider tree={envTree} initialActiveRequestId="req">
        <EnvProbe />
      </WorkspaceProvider>,
    );
    resetLog();

    await user.click(screen.getByRole("button", { name: /use prod/i }));

    expect(screen.getByTestId("active-env")).toHaveTextContent("prod");
    await waitFor(() => {
      expect(
        allMessages().some(
          (line) => line.startsWith("[env]") && line.includes("name=prod"),
        ),
      ).toBe(true);
    });
    expect(
      allMessages().filter((line) => line.includes("secret-value")),
    ).toEqual([]);
  });
});

function WindowFullscreenSettingsSync({
  controller,
}: {
  controller: WindowController;
}) {
  const { settings, saveWindowFullscreen } = useSettings();
  return (
    <WindowFullscreenSync
      controller={controller}
      saved={settings.windowFullscreen}
      onSave={saveWindowFullscreen}
    />
  );
}

describe("window log lines (AC-011)", () => {
  // AC-011, TC-026 - side-effect-contract: a fullscreen change names the new state.
  it("should write a [window] line with fullscreen=true if the window enters fullscreen", async () => {
    const fake = createFakeWindowController();
    render(
      <SettingsProvider
        store={createInMemorySettingsStore({ ...DEFAULT_SETTINGS })}
      >
        <WindowFullscreenSettingsSync controller={fake.controller} />
      </SettingsProvider>,
    );
    await waitFor(() => {
      expect(fake.isSubscribed()).toBe(true);
    });
    resetLog();

    act(() => {
      fake.emit(true);
    });

    await waitFor(() => {
      expect(
        allMessages().some(
          (line) =>
            line.startsWith("[window]") && line.includes("fullscreen=true"),
        ),
      ).toBe(true);
    });
  });
});
