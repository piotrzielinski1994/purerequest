import type { LogStream } from "@pziel/pureui";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Console } from "@/components/workspace/console";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { fixtureTree } from "./fixtures";

function createFakeLogStream() {
  const listeners = new Set<(raw: string, level: number) => void>();
  const stream: LogStream = {
    subscribe: (onLine) => {
      listeners.add(onLine);
      return Promise.resolve(() => {
        listeners.delete(onLine);
      });
    },
  };
  const emit = (raw: string) => {
    act(() => {
      for (const listener of listeners) {
        listener(raw, 3);
      }
    });
  };
  return { stream, emit };
}

function consoleRegion(): HTMLElement {
  return screen.getByRole("region", { name: /console/i });
}

function logItemCount(): number {
  return within(
    screen.getByRole("list", { name: "Application logs" }),
  ).queryAllByRole("listitem").length;
}

// Places every scroll container between the log list and the Console region at `scrollTop` of a
// 1000px-high content in a 200px viewport, then fires the user's scroll on each.
function scrollLogsTo(scrollTop: number) {
  const list = screen.getByRole("list", { name: "Application logs" });
  const region = consoleRegion();
  for (
    let el: HTMLElement | null = list.parentElement;
    el && el !== region;
    el = el.parentElement
  ) {
    Object.defineProperty(el, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(el, "clientHeight", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(el, "scrollTop", {
      configurable: true,
      writable: true,
      value: scrollTop,
    });
    el.dispatchEvent(new Event("scroll"));
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Console Logs tab on the shared LogsPanel (F2)", () => {
  // AC-016 (UI States "Scrolled up") - behavior: a new line does not pull a scrolled-up list down,
  // and following resumes once the user is back at the bottom
  it("should not scroll to a new log line if the user scrolled the Logs list up, and follow again at the bottom", async () => {
    const user = userEvent.setup();
    const { stream, emit } = createFakeLogStream();
    render(
      <WorkspaceProvider
        tree={fixtureTree}
        initialExpandedIds={[]}
        logStream={stream}
      >
        <Console />
      </WorkspaceProvider>,
    );
    await act(async () => {});
    for (const seq of [1, 2, 3]) {
      emit(`[12:00:0${seq}][INFO] [http] GET https://api/x seq=${seq}`);
    }
    await user.click(screen.getByRole("button", { name: /^Logs/ }));
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    scrollLogsTo(100);
    scrollIntoView.mockClear();
    emit("[12:00:04][INFO] [http] GET https://api/x seq=4");

    expect(logItemCount()).toBe(4);
    expect(scrollIntoView).not.toHaveBeenCalled();

    scrollLogsTo(795);
    emit("[12:00:05][INFO] [http] GET https://api/x seq=5");

    expect(logItemCount()).toBe(5);
    expect(scrollIntoView).toHaveBeenCalled();
  });
});
