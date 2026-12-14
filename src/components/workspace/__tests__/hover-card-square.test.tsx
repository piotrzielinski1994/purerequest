import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { UrlBar } from "@/components/workspace/url-bar";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import type { TreeNode } from "@/lib/workspace/model";
import { emptyBody, emptyParams } from "@/lib/workspace/model";

const tree: TreeNode[] = [
  {
    kind: "folder",
    id: "root",
    name: "Echo",
    config: {
      variables: [{ key: "baseUrl", value: "https://api.example.com" }],
    },
    children: [
      {
        kind: "request",
        id: "req",
        name: "Req",
        method: "GET",
        url: "{{baseUrl}}/get",
        body: emptyBody(),
        params: emptyParams(),
        config: {},
      },
    ],
  },
];

describe("URL bar token hover card (R1)", () => {
  // AC-018, TC-030 - behavior: the token hover card is square (design.md) and popover-coloured
  it("should render a square popover-coloured hover card if a URL token is hovered", async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider
        tree={tree}
        initialActiveRequestId="req"
        initialExpandedIds={["root"]}
      >
        <UrlBar />
      </WorkspaceProvider>,
    );

    await user.hover(screen.getByText("{{baseUrl}}"));
    await screen.findByRole("textbox", { name: /value/i });

    const card = document.querySelector<HTMLElement>(
      '[data-slot="hover-card-content"]',
    );
    expect(card).not.toBeNull();
    expect(card?.className).not.toMatch(/(^|\s)rounded(-|\s|$)/);
    expect(card?.className).toMatch(/(^|\s)bg-popover(\s|$)/);
  });
});
