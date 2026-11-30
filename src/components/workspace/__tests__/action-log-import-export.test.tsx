import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import type { OpenapiReader } from "@/lib/openapi/reader";
import type { PostmanCollectionReader } from "@/lib/postman/reader";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import type { RequestNode, TreeNode } from "@/lib/workspace/model";
import { authOf, emptyBody, emptyParams } from "@/lib/workspace/model";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  }),
  Toaster: () => null,
}));

type Level = keyof typeof log;

const messages = (level: Level): string[] =>
  log[level].mock.calls.map((call) => String(call[0]));

const resetLog = () => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
};

beforeEach(() => {
  resetLog();
});

const SCHEMA =
  "https://schema.getpostman.com/json/collection/v2.1.0/collection.json";

const seedRequest: RequestNode = {
  kind: "request",
  id: "req-seed",
  name: "seed",
  method: "POST",
  url: "https://api.example.com/seed",
  body: emptyBody(),
  params: emptyParams(),
  config: { auth: authOf({ active: "none" }) },
};

const baseTree: TreeNode[] = [seedRequest];

const FIVE_REQUEST_COLLECTION = {
  "Five API.postman_collection.json": JSON.stringify({
    info: { name: "Five API", schema: SCHEMA },
    item: [1, 2, 3, 4, 5].map((index) => ({
      name: `Ping ${index}`,
      request: {
        method: "GET",
        url: { raw: `https://imported.test/ping/${index}` },
      },
    })),
  }),
};

function renderShell(
  opts: {
    postmanReader?: PostmanCollectionReader;
    openapiReader?: OpenapiReader;
    activeId?: string;
  } = {},
) {
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    shortcuts: {},
  });
  return render(
    <SettingsProvider store={store}>
      <WorkspaceProvider
        tree={baseTree}
        consoleLines={[]}
        initialActiveRequestId={opts.activeId}
        initialOpenRequestIds={opts.activeId ? [opts.activeId] : undefined}
        onTreeChange={() => Promise.resolve({ ok: true })}
      >
        <WorkspaceLayout
          postmanReader={opts.postmanReader}
          openapiReader={opts.openapiReader}
        />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
}

async function runPaletteCommand(
  user: ReturnType<typeof userEvent.setup>,
  name: RegExp,
) {
  await user.keyboard("{Control>}k{/Control}");
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByText(name));
}

describe("import log lines (AC-008)", () => {
  // AC-008, TC-018 - side-effect-contract: start line, then an outcome line with count=5.
  it("should write an [import] start line and an outcome line with count=5 if a 5-request Postman collection is imported", async () => {
    const user = userEvent.setup();
    renderShell({
      postmanReader: {
        pick: () =>
          Promise.resolve({
            name: "picked-dir",
            files: FIVE_REQUEST_COLLECTION,
          }),
      },
    });
    await screen.findByRole("region", { name: /console/i });
    resetLog();

    await runPaletteCommand(user, /import postman collection/i);

    expect(await screen.findByText("Five API")).toBeInTheDocument();
    await waitFor(() => {
      const importLines = messages("info").filter((line) =>
        line.startsWith("[import]"),
      );
      const outcome = importLines.findIndex((line) => line.includes("count=5"));
      expect(outcome).toBeGreaterThan(0);
    });
  });

  // AC-008, TC-019 - side-effect-contract: a cancelled picker is info, not error.
  it("should write an [import] info line with cancelled and no error line if the picker returns null", async () => {
    const user = userEvent.setup();
    renderShell({ postmanReader: { pick: () => Promise.resolve(null) } });
    await screen.findByRole("region", { name: /console/i });
    resetLog();

    await runPaletteCommand(user, /import postman collection/i);

    await waitFor(() => {
      expect(
        messages("info").some(
          (line) => line.startsWith("[import]") && line.includes("cancelled"),
        ),
      ).toBe(true);
    });
    expect(log.error).not.toHaveBeenCalled();
  });

  // AC-008, TC-020 - side-effect-contract: a reader failure writes an error line with the parse reason.
  it("should write an [import] error line with the parse reason if the OpenAPI reader rejects", async () => {
    const user = userEvent.setup();
    renderShell({
      openapiReader: {
        pick: () =>
          Promise.reject(new Error("bad indentation of a mapping entry (3:5)")),
      },
    });
    await screen.findByRole("region", { name: /console/i });
    resetLog();

    await runPaletteCommand(user, /import openapi document/i);

    await waitFor(() => {
      expect(
        messages("error").some(
          (line) =>
            line.startsWith("[import]") &&
            line.includes("bad indentation of a mapping entry (3:5)"),
        ),
      ).toBe(true);
    });
  });
});

describe("copy-as-code log line (AC-008)", () => {
  // AC-008, TC-021 - side-effect-contract: copy-as-code names the target language.
  it("should write an [export] line with target=fetch if the request is copied as JavaScript fetch", async () => {
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue();
    renderShell({ activeId: "req-seed" });
    await screen.findByRole("region", { name: /console/i });

    await runPaletteCommand(user, /copy as code/i);
    const trigger = await screen.findByRole("combobox", { name: /language/i });
    const dialog = trigger.closest('[role="dialog"]') as HTMLElement;
    await user.click(trigger);
    await user.click(
      await screen.findByRole("option", { name: /javascript - fetch/i }),
    );
    resetLog();
    await user.click(within(dialog).getByRole("button", { name: /^copy$/i }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      const all = [...messages("info"), ...messages("debug")];
      expect(
        all.some(
          (line) =>
            line.startsWith("[export]") && line.includes("target=fetch"),
        ),
      ).toBe(true);
    });

    writeText.mockRestore();
  });
});
