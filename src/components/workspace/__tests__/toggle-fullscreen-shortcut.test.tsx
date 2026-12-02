import type { WindowController } from "@pziel/pureui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Main } from "@/components/workspace/main";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { WindowControllerProvider } from "@/lib/window/window-controller-context";
import { createFakeHttpClient } from "./fake-http-client";
import { fixtureTree } from "./fixtures";

function stubMatchMedia() {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia;
}

function createFakeController(fullscreen: boolean) {
  return {
    isFullscreen: vi.fn(() => Promise.resolve(fullscreen)),
    setFullscreen: vi.fn(() => Promise.resolve()),
    onFullscreenChange: vi.fn(() => Promise.resolve(() => {})),
  } satisfies WindowController;
}

function renderMain(controller: WindowController) {
  stubMatchMedia();
  return render(
    <SettingsProvider store={createInMemorySettingsStore(DEFAULT_SETTINGS)}>
      <WindowControllerProvider controller={controller}>
        <ThemeProvider>
          <WorkspaceProvider
            tree={fixtureTree}
            httpClient={createFakeHttpClient()}
          >
            <Main />
          </WorkspaceProvider>
        </ThemeProvider>
      </WindowControllerProvider>
    </SettingsProvider>,
  );
}

describe("toggle-fullscreen shortcut", () => {
  // behavior: F11 on a windowed app enters fullscreen
  it("should enter fullscreen if F11 fires while windowed", async () => {
    const user = userEvent.setup();
    const controller = createFakeController(false);
    renderMain(controller);
    await screen.findByRole("region", { name: /console/i });

    await user.keyboard("{F11}");

    await waitFor(() => {
      expect(controller.setFullscreen).toHaveBeenCalledWith(true);
    });
  });

  // behavior: F11 on a fullscreen app leaves fullscreen
  it("should leave fullscreen if F11 fires while fullscreen", async () => {
    const user = userEvent.setup();
    const controller = createFakeController(true);
    renderMain(controller);
    await screen.findByRole("region", { name: /console/i });

    await user.keyboard("{F11}");

    await waitFor(() => {
      expect(controller.setFullscreen).toHaveBeenCalledWith(false);
    });
  });
});
