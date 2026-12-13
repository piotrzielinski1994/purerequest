import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ResponsePane } from "@/components/workspace/response-pane";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { RESPONSE_RENDER_LIMIT_BYTES } from "@/lib/http/format";
import type { RequestResponse } from "@/lib/workspace/model";
import { createFakeHttpClient, type FakeHttpClient } from "./fake-http-client";
import { fixtureTree } from "./fixtures";

function SendButton() {
  const { activeRequestId, sendRequest } = useWorkspace();
  return (
    <button
      type="button"
      onClick={() => {
        if (activeRequestId !== null) {
          sendRequest(activeRequestId);
        }
      }}
    >
      probe send
    </button>
  );
}

function renderWithResponse(response: RequestResponse) {
  const client: FakeHttpClient = createFakeHttpClient({ ok: true, response });
  render(
    <WorkspaceProvider
      tree={fixtureTree}
      initialExpandedIds={["folder-auth", "folder-oauth"]}
      initialActiveRequestId="req-token"
      httpClient={client}
    >
      <SendButton />
      <ResponsePane />
    </WorkspaceProvider>,
  );
  return userEvent.setup();
}

async function clickSend(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /probe send/i }));
}

const SMALL_BODY = JSON.stringify({ args: { foo: "bar" } }, null, 2);

describe("ResponsePane - formatted status row", () => {
  // AC-004 - behavior: a kilobyte-range size renders as KB, not raw bytes.
  it("should show the size as 2.0KB if the response is 2048 bytes", async () => {
    const user = renderWithResponse({
      status: 200,
      timeMs: 1523,
      sizeBytes: 2048,
      body: SMALL_BODY,
      headers: [],
    });

    await clickSend(user);

    await screen.findByText("200");
    expect(screen.getByText("2.0KB")).toBeInTheDocument();
    expect(screen.getByText("1.52s")).toBeInTheDocument();
  });
});

describe("ResponsePane - big-body render guard", () => {
  // TC-004, AC-005 - behavior: the full huge string is not fed into the viewer.
  it("should not hand the full string to the viewer if the body exceeds the render limit", async () => {
    const hugeBody = "x".repeat(RESPONSE_RENDER_LIMIT_BYTES + 1);
    const user = renderWithResponse({
      status: 200,
      timeMs: 5,
      sizeBytes: hugeBody.length,
      body: hugeBody,
      headers: [],
    });

    await clickSend(user);

    await screen.findByText(/too large|showing the first/i);
    // The full string must never reach the viewer: the JSON editor is not
    // mounted at all for an over-limit body, and the preview that IS rendered is
    // bounded to the render limit, shorter than the body.
    expect(document.querySelector(".cm-editor")).toBeNull();
    const preview = document.querySelector<HTMLElement>("pre");
    expect(preview).not.toBeNull();
    expect((preview?.textContent ?? "").length).toBeLessThan(hugeBody.length);
    expect((preview?.textContent ?? "").length).toBeLessThanOrEqual(
      RESPONSE_RENDER_LIMIT_BYTES,
    );
  });

  // TC-005, AC-005 - behavior: a body exactly at the limit renders fully (inclusive).
  it("should render the full body with the filter if the body is exactly at the limit", async () => {
    const atBody = JSON.stringify({ b: "" });
    const overhead = atBody.length;
    const padded = "z".repeat(RESPONSE_RENDER_LIMIT_BYTES - overhead);
    const exactBody = JSON.stringify({ b: padded });
    expect(exactBody.length).toBe(RESPONSE_RENDER_LIMIT_BYTES);
    const user = renderWithResponse({
      status: 200,
      timeMs: 5,
      sizeBytes: exactBody.length,
      body: exactBody,
      headers: [],
    });

    await clickSend(user);

    await screen.findByText("200");
    expect(
      screen.getByRole("textbox", { name: /filter response/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/too large|showing the first/i),
    ).not.toBeInTheDocument();
  });
});
