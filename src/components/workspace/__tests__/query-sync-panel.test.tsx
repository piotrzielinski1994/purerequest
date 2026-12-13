import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RequestPane } from "@/components/workspace/request-pane";
import { UrlBar } from "@/components/workspace/url-bar";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import type { KeyValue, RequestNode, TreeNode } from "@/lib/workspace/model";
import { emptyBody } from "@/lib/workspace/model";

type OnTreeChange = (
  tree: TreeNode[],
) => Promise<{ ok: true } | { ok: false; error: string }>;

const requestWith = (
  overrides: Partial<RequestNode> & { query?: KeyValue[] },
): TreeNode[] => {
  const { query, params, ...rest } = overrides;
  return [
    {
      kind: "request",
      id: "req-1",
      name: "Req",
      method: "GET",
      url: "https://api.com/get",
      body: emptyBody(),
      config: {},
      ...rest,
      params: params ?? { path: [], query: query ?? [] },
    },
  ];
};

function SaveProbe() {
  const { saveActiveEditor, saveActiveRequest } = useWorkspace();
  return (
    <button
      type="button"
      onClick={() => {
        if (!saveActiveEditor()) {
          saveActiveRequest();
        }
      }}
    >
      fire save
    </button>
  );
}

function renderPane(
  tree: TreeNode[],
  onTreeChange: OnTreeChange = vi.fn().mockResolvedValue({ ok: true }),
) {
  return render(
    <WorkspaceProvider
      tree={tree}
      initialActiveRequestId="req-1"
      initialOpenRequestIds={["req-1"]}
      onTreeChange={onTreeChange}
    >
      <SaveProbe />
      <UrlBar />
      <RequestPane />
    </WorkspaceProvider>,
  );
}

describe("URL -> Query grid (AC-011, AC-014)", () => {
  // AC-011 - behavior: typing ?qwe=123 into the URL adds an enabled grid row.
  it("should add an enabled Query row when ?key=value is typed into the URL", async () => {
    const user = userEvent.setup();
    renderPane(requestWith({}));

    const urlInput = screen.getByRole("textbox", { name: /url/i });
    await user.clear(urlInput);
    await user.type(urlInput, "https://api.com/get?qwe=123");

    // Query is the default sub-view; the typed param shows up as a row.
    expect(screen.getByDisplayValue("qwe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("123")).toBeInTheDocument();
  });
});

describe("Query grid -> URL (AC-012, AC-013)", () => {
  // AC-013 - side-effect-contract: unchecking a query row removes it from the URL.
  it("should remove a param from the URL when its Query row is disabled", async () => {
    const user = userEvent.setup();
    renderPane(
      requestWith({
        url: "https://api.com/get?qwe=123",
        query: [{ key: "qwe", value: "123", enabled: true }],
      }),
    );

    await user.click(screen.getByRole("checkbox", { name: /enable qwe/i }));

    const urlInput = screen.getByRole("textbox", { name: /url/i });
    expect(urlInput).toHaveValue("https://api.com/get");
  });
});
