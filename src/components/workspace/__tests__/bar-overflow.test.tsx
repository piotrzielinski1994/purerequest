import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RequestPane } from "@/components/workspace/request-pane";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { fixtureTree } from "./fixtures";

// Slice A is a CSS-contract: each section bar (the `h-10.25 items-stretch`
// wrapper directly around the TabsList / Select trigger) must own its own
// horizontal scroller so its tabs scroll instead of clipping when the pane is
// narrow. jsdom can't measure layout, so we assert the rendered class that
// delivers the scroll (`overflow-x-auto`). We locate the bar by finding the
// labelled control and walking up to the nearest ancestor whose className
// carries the `h-10.25` bar marker.

describe("section bar horizontal overflow (AC-001/002)", () => {
  // The shadcn TabsTrigger base ships an `::after` underline at `bottom-[-5px]`
  // that pane tabs never use (active state is an inset shadow). Under
  // `overflow-x-auto` that 5px-tall pseudo forces `overflow-y:auto` -> a stray
  // draggable vertical scroll. Pane triggers must hide it (`after:hidden`).
  it("should hide the underline pseudo on section tabs so the bar has no vertical scroll", () => {
    render(
      <WorkspaceProvider tree={fixtureTree} initialActiveRequestId="req-token">
        <RequestPane />
      </WorkspaceProvider>,
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs.length).toBeGreaterThan(0);
    tabs.forEach((tab) => {
      expect(tab.className).toContain("after:hidden");
    });
  });
});
