import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import type { ResponseState } from "@/lib/http/model";
import type { PostmanExportWriter } from "@/lib/postman/writer";
import type { TreeNode } from "@/lib/workspace/model";
import { authOf, emptyParams } from "@/lib/workspace/model";
import { createFakeHttpClient } from "./fake-http-client";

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

const allMessages = (): string[] =>
  Object.values(log).flatMap((fn) =>
    fn.mock.calls.map((call) => String(call[0])),
  );

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
});

const secretTree: TreeNode[] = [
  {
    kind: "folder",
    id: "folder-secret",
    name: "Secret",
    config: {},
    children: [
      {
        kind: "request",
        id: "req-login",
        name: "login",
        method: "POST",
        url: "https://api.example.com/login",
        body: {
          active: "json",
          types: {
            json: '{"password":"p"}',
            form: [],
            multipart: [],
            graphql: { query: "", variables: "" },
          },
        },
        params: emptyParams(),
        config: {
          headers: [
            { key: "Authorization", value: "Bearer s3cret" },
            { key: "X-Token", value: "{{process.env.TOKEN}}" },
          ],
          auth: authOf({ active: "none" }),
        },
      },
    ],
  },
];

const CURL =
  "curl -X POST https://api.example.com/login -H 'Authorization: Bearer s3cret' -H 'X-Token: t0k' -d '{\"password\":\"p\"}'";

function describeState(state: ResponseState): string {
  return state.status === "success"
    ? `success:${state.response.status}`
    : state.status;
}

function SecretProbe() {
  const { sendRequest, importCurl, exportPostman, responseState } =
    useWorkspace();
  return (
    <div>
      <span data-testid="state">
        {describeState(responseState("req-login"))}
      </span>
      <button type="button" onClick={() => sendRequest("req-login")}>
        send login
      </button>
      <button type="button" onClick={() => importCurl(CURL)}>
        import curl
      </button>
      <button type="button" onClick={() => exportPostman("folder-secret")}>
        export postman
      </button>
    </div>
  );
}

describe("log lines carry no secrets (AC-014)", () => {
  // AC-014, TC-032 - side-effect-contract: send, import and export lines never contain header values, bodies or env values.
  it("should write send, import and export lines without the token, the password body or the env value", async () => {
    const user = userEvent.setup();
    const writer: PostmanExportWriter = { save: () => Promise.resolve(true) };
    render(
      <WorkspaceProvider
        tree={secretTree}
        initialExpandedIds={["folder-secret"]}
        initialOpenRequestIds={["req-login"]}
        initialActiveRequestId="req-login"
        processEnv={{ TOKEN: "t0k" }}
        httpClient={createFakeHttpClient()}
        postmanWriter={writer}
        onTreeChange={() => Promise.resolve({ ok: true })}
      >
        <SecretProbe />
      </WorkspaceProvider>,
    );

    await user.click(screen.getByRole("button", { name: /send login/i }));
    await waitFor(() => {
      expect(screen.getByTestId("state")).toHaveTextContent("success:200");
    });
    await user.click(screen.getByRole("button", { name: /import curl/i }));
    await user.click(screen.getByRole("button", { name: /export postman/i }));

    await waitFor(() => {
      const lines = allMessages();
      expect(lines.some((line) => line.startsWith("[http]"))).toBe(true);
      expect(lines.some((line) => line.startsWith("[import]"))).toBe(true);
      expect(lines.some((line) => line.startsWith("[export]"))).toBe(true);
    });
    const leaking = allMessages().filter(
      (line) =>
        line.includes("s3cret") ||
        line.includes('"password"') ||
        line.includes("t0k"),
    );
    expect(leaking).toEqual([]);
  });
});
