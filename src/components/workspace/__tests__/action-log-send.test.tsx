import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import type { ResponseState, SendResult } from "@/lib/http/model";
import { createFakeScriptRunner } from "@/lib/scripts/fake-runner";
import type { ScriptApi, ScriptRunner } from "@/lib/scripts/model";
import type { TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";
import { createFakeHttpClient, type FakeHttpClient } from "./fake-http-client";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", () => ({ log }));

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

const makeTree = (
  scripts: { pre?: string; post?: string } = {},
): TreeNode[] => [
  {
    kind: "folder",
    id: "folder-root",
    name: "Root",
    config: {},
    children: [
      {
        kind: "request",
        id: "req-main",
        name: "main",
        method: "GET",
        url: "https://api.example.com/thing",
        body: emptyBody(),
        params: emptyParams(),
        config: { scripts },
      },
    ],
  },
];

function describeState(state: ResponseState): string {
  if (state.status === "success") {
    return `success:${state.response.status}`;
  }
  if (state.status === "error") {
    return `error:${state.message}`;
  }
  return state.status;
}

function SendProbe() {
  const {
    sendRequest,
    cancelRequest,
    newRequest,
    responseState,
    consoleLines,
  } = useWorkspace();
  return (
    <div>
      <span data-testid="state">
        {describeState(responseState("req-main"))}
      </span>
      <span data-testid="console">{consoleLines.join("\n")}</span>
      <button type="button" onClick={() => newRequest()}>
        new request
      </button>
      <button type="button" onClick={() => sendRequest("req-main")}>
        send main
      </button>
      <button type="button" onClick={() => cancelRequest("req-main")}>
        cancel main
      </button>
    </div>
  );
}

function renderProbe(opts: {
  client: FakeHttpClient;
  tree?: TreeNode[];
  scriptRunner?: ScriptRunner;
}) {
  return render(
    <WorkspaceProvider
      tree={opts.tree ?? makeTree()}
      consoleLines={[]}
      initialExpandedIds={["folder-root"]}
      initialOpenRequestIds={["req-main"]}
      initialActiveRequestId="req-main"
      httpClient={opts.client}
      scriptRunner={opts.scriptRunner ?? createFakeScriptRunner()}
      onTreeChange={() => Promise.resolve({ ok: true })}
    >
      <SendProbe />
    </WorkspaceProvider>,
  );
}

const ok200: SendResult = {
  ok: true,
  response: { status: 200, timeMs: 12, sizeBytes: 0, body: "", headers: [] },
};

describe("Console tab stays script-only (AC-004)", () => {
  // AC-004, TC-008 - behavior: action lines go to the log, never the Console tab.
  it("should keep [tree] and [http] lines out of the Console tab and still show [post] script output if a request is created and sent", async () => {
    const user = userEvent.setup();
    const runner = createFakeScriptRunner((api: ScriptApi) => {
      api.console.log("hi");
    });
    renderProbe({
      client: createFakeHttpClient(ok200),
      tree: makeTree({ post: "/* post */" }),
      scriptRunner: runner,
    });

    await user.click(screen.getByRole("button", { name: /new request/i }));
    await user.click(screen.getByRole("button", { name: /send main/i }));

    await waitFor(() => {
      expect(screen.getByTestId("state")).toHaveTextContent("success:200");
    });
    await waitFor(() => {
      expect(messages("info").some((line) => line.startsWith("[http]"))).toBe(
        true,
      );
    });
    const consoleText = screen.getByTestId("console").textContent ?? "";
    expect(consoleText).toMatch(/\[post\].*hi/);
    expect(consoleText).not.toContain("[tree]");
    expect(consoleText).not.toContain("[http]");
  });
});

describe("send log lines (AC-007)", () => {
  // AC-007, TC-014 - side-effect-contract: start line with method + name, outcome with status + ms.
  it("should write a start line with method and name and an outcome line with status=200 and ms=12 if the send succeeds", async () => {
    const user = userEvent.setup();
    renderProbe({ client: createFakeHttpClient(ok200) });
    resetLog();

    await user.click(screen.getByRole("button", { name: /send main/i }));

    await waitFor(() => {
      expect(screen.getByTestId("state")).toHaveTextContent("success:200");
    });
    await waitFor(() => {
      const httpLines = messages("info").filter((line) =>
        line.startsWith("[http]"),
      );
      const start = httpLines.findIndex(
        (line) => line.includes("GET") && line.includes("main"),
      );
      const outcome = httpLines.findIndex(
        (line) => line.includes("status=200") && line.includes("ms=12"),
      );
      expect(start).toBeGreaterThanOrEqual(0);
      expect(outcome).toBeGreaterThan(start);
    });
  });

  // AC-007, TC-015 - side-effect-contract: a transport failure writes an error line with the reason.
  it("should write an [http] error line with the reason if the transport fails", async () => {
    const user = userEvent.setup();
    renderProbe({
      client: createFakeHttpClient({ ok: false, error: "connection refused" }),
    });
    resetLog();

    await user.click(screen.getByRole("button", { name: /send main/i }));

    await waitFor(() => {
      expect(screen.getByTestId("state")).toHaveTextContent(
        "error:connection refused",
      );
    });
    await waitFor(() => {
      expect(
        messages("error").some(
          (line) =>
            line.startsWith("[http]") && line.includes("connection refused"),
        ),
      ).toBe(true);
    });
  });

  // AC-007, AC-012, TC-016 - side-effect-contract: a user cancel is info, never error.
  it("should write an [http] cancel info line and no error line if the user cancels an in-flight send", async () => {
    const user = userEvent.setup();
    renderProbe({ client: createFakeHttpClient(ok200, { manual: true }) });
    resetLog();

    await user.click(screen.getByRole("button", { name: /send main/i }));
    await waitFor(() => {
      expect(screen.getByTestId("state")).toHaveTextContent("sending");
    });
    await user.click(screen.getByRole("button", { name: /cancel main/i }));

    await waitFor(() => {
      expect(screen.getByTestId("state")).toHaveTextContent("idle");
    });
    await waitFor(() => {
      expect(
        messages("info").some((line) => /^\[http\] cancel/.test(line)),
      ).toBe(true);
    });
    expect(log.error).not.toHaveBeenCalled();
  });

  // AC-007, AC-004, TC-017 - side-effect-contract: a failed pre script warns in the log; its error stays in the Console tab.
  it("should write a [script] warn line and keep the thrown error in the Console tab if the pre-request script throws", async () => {
    const user = userEvent.setup();
    const runner = createFakeScriptRunner(() => {
      throw new Error("boom-pre");
    });
    renderProbe({
      client: createFakeHttpClient(ok200),
      tree: makeTree({ pre: "/* pre */" }),
      scriptRunner: runner,
    });
    resetLog();

    await user.click(screen.getByRole("button", { name: /send main/i }));

    await waitFor(() => {
      expect(screen.getByTestId("console")).toHaveTextContent("boom-pre");
    });
    await waitFor(() => {
      expect(messages("warn").some((line) => line.startsWith("[script]"))).toBe(
        true,
      );
    });
  });
});
