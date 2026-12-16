import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import type { HttpClient, HttpRequest, SendResult } from "@/lib/http/model";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import type { TreeNode } from "@/lib/workspace/model";
import { fixtureTree } from "./fixtures";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

const infoLines = (): string[] =>
  log.info.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

type User = ReturnType<typeof userEvent.setup>;

const envTree: TreeNode[] = [
  {
    kind: "folder",
    id: "folder-env",
    name: "Envs",
    config: { environments: [{ name: "prod", variables: [] }] },
    children: [],
  },
];

function hangingClient(): HttpClient & {
  calls: HttpRequest[];
  cancelled: string[];
} {
  const calls: HttpRequest[] = [];
  const cancelled: string[] = [];
  return {
    calls,
    cancelled,
    send: (req) => {
      calls.push(req);
      return new Promise<SendResult>(() => {});
    },
    cancel: (requestId) => {
      cancelled.push(requestId);
      return Promise.resolve();
    },
  };
}

function renderShell(
  options: {
    tree?: TreeNode[];
    initialActiveRequestId?: string;
    httpClient?: HttpClient;
    initialLogLines?: string[];
  } = {},
) {
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    shortcuts: {},
  });
  return render(
    <SettingsProvider store={store}>
      <WorkspaceProvider
        tree={options.tree ?? fixtureTree}
        consoleLines={["[12:00:00] Ready."]}
        initialLogLines={options.initialLogLines}
        initialExpandedIds={["folder-auth", "folder-oauth"]}
        initialActiveRequestId={options.initialActiveRequestId}
        httpClient={options.httpClient}
      >
        <WorkspaceLayout />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

async function runFromPalette(user: User, name: string) {
  await user.keyboard("{Control>}k{/Control}");
  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getByRole("combobox"), name);
  await user.click(await within(dialog).findByText(name));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
}

async function selectTreeRow(user: User, name: string) {
  const tree = await screen.findByRole("tree", { name: /collection/i });
  await user.click(within(tree).getByRole("treeitem", { name }));
}

async function openFolderEnvTab(user: User) {
  await selectTreeRow(user, "Envs");
  await user.keyboard("{F4}");
  const sections = await screen.findByRole("tablist", {
    name: /folder sections/i,
  });
  // A pointer click is swallowed in jsdom by the resizable handles' document
  // pointerdown listener (zero-size rects), and Radix tabs activate on mousedown;
  // focusing the trigger activates it the keyboard way.
  const envTab = within(sections).getByRole("tab", { name: "Env" });
  act(() => envTab.focus());
  await screen.findByRole("tablist", { name: /env views/i });
}

describe("Edit (edit-node)", () => {
  it("should open the selected folder's config editor if Edit is run from the palette", async () => {
    const user = userEvent.setup();
    renderShell();
    await selectTreeRow(user, "Users");

    await runFromPalette(user, "Edit");

    expect(
      await screen.findByRole("tablist", { name: /folder sections/i }),
    ).toBeInTheDocument();
  });

  it("should open the selected folder's config editor if F4 is pressed", async () => {
    const user = userEvent.setup();
    renderShell();
    await selectTreeRow(user, "Users");

    await user.keyboard("{F4}");

    expect(
      await screen.findByRole("tablist", { name: /folder sections/i }),
    ).toBeInTheDocument();
  });

  it("should log a skip if Edit runs with no selection and no active request", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByRole("region", { name: /console/i });

    await runFromPalette(user, "Edit");

    expect(infoLines()).toContain(
      "[app] action skipped id=edit-node reason=no-target",
    );
  });
});

describe("Stop request (cancel-request)", () => {
  it("should cancel the in-flight send if Stop request is run from the palette", async () => {
    const user = userEvent.setup();
    const client = hangingClient();
    renderShell({ initialActiveRequestId: "req-profile", httpClient: client });
    const bar = await screen.findByRole("group", { name: /url bar/i });
    await user.click(within(bar).getByRole("button", { name: /send/i }));
    await within(bar).findByRole("button", { name: /stop/i });

    await runFromPalette(user, "Stop request");

    await waitFor(() => {
      expect(client.cancelled).toEqual([client.calls[0].requestId]);
    });
    expect(
      within(bar).getByRole("button", { name: /send/i }),
    ).toBeInTheDocument();
  });

  it("should cancel the in-flight send if Mod+. is pressed", async () => {
    const user = userEvent.setup();
    const client = hangingClient();
    renderShell({ initialActiveRequestId: "req-profile", httpClient: client });
    const bar = await screen.findByRole("group", { name: /url bar/i });
    await user.click(within(bar).getByRole("button", { name: /send/i }));
    await within(bar).findByRole("button", { name: /stop/i });

    await user.keyboard("{Control>}.{/Control}");

    await waitFor(() => {
      expect(client.cancelled).toEqual([client.calls[0].requestId]);
    });
  });
});

describe("Clear console / Clear logs", () => {
  it("should empty the console tab if Clear console is run from the palette", async () => {
    const user = userEvent.setup();
    renderShell();
    const consoleRegion = await screen.findByRole("region", {
      name: /console/i,
    });
    expect(within(consoleRegion).getByText(/Ready\./)).toBeInTheDocument();

    await runFromPalette(user, "Clear console");

    expect(within(consoleRegion).queryByText(/Ready\./)).toBeNull();
    expect(infoLines()).toContain("[layout] clear console lines=1");
  });

  it("should empty the console tab if Mod+Alt+K is pressed", async () => {
    const user = userEvent.setup();
    renderShell();
    const consoleRegion = await screen.findByRole("region", {
      name: /console/i,
    });

    await user.keyboard("{Control>}{Alt>}k{/Alt}{/Control}");

    expect(within(consoleRegion).queryByText(/Ready\./)).toBeNull();
  });

  it("should empty the logs tab if Clear logs is run from the palette", async () => {
    const user = userEvent.setup();
    renderShell({ initialLogLines: ["[workspace] loaded marker-line"] });
    const consoleRegion = await screen.findByRole("region", {
      name: /console/i,
    });
    await user.click(within(consoleRegion).getByText(/^Logs/));
    expect(
      await within(consoleRegion).findByText(/marker-line/),
    ).toBeInTheDocument();

    await runFromPalette(user, "Clear logs");

    expect(within(consoleRegion).queryByText(/marker-line/)).toBeNull();
    expect(infoLines()).toContain("[layout] clear logs lines=1");
  });
});

describe("Add / Delete environment", () => {
  it("should open the new-environment dialog if Add environment is run from the palette", async () => {
    const user = userEvent.setup();
    renderShell({ tree: envTree });
    await openFolderEnvTab(user);

    await user.keyboard("{Control>}k{/Control}");
    const palette = await screen.findByRole("dialog");
    await user.type(within(palette).getByRole("combobox"), "Add environment");
    await user.click(await within(palette).findByText("Add environment"));

    expect(
      await screen.findByRole("dialog", { name: "New environment" }),
    ).toBeInTheDocument();
    expect(infoLines()).toContain("[env] add environment prompt");
  });

  it("should ask to delete the picked environment if Mod+Shift+Backspace is pressed", async () => {
    const user = userEvent.setup();
    renderShell({ tree: envTree });
    await openFolderEnvTab(user);

    await user.keyboard("{Control>}{Shift>}{Backspace}{/Shift}{/Control}");

    expect(
      await screen.findByRole("dialog", {
        name: 'Delete environment "prod"?',
      }),
    ).toBeInTheDocument();
  });

  it("should log a skip if Delete environment runs with no folder Env tab open", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByRole("region", { name: /console/i });

    await runFromPalette(user, "Delete environment");

    expect(infoLines()).toContain(
      "[env] delete environment skipped reason=no-env-view",
    );
  });
});
