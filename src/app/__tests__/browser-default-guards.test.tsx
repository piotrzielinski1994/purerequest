import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppProviders } from "@/app/providers";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { fixtureTree } from "../../components/workspace/__tests__/fixtures";

function renderProviders() {
  return render(
    <AppProviders>
      <div data-testid="plain">plain</div>
    </AppProviders>,
  );
}

function keyDown(init: KeyboardEventInit): boolean {
  return fireEvent.keyDown(document.body, init);
}

describe("browser default guards", () => {
  it("should prevent the native menu if the user right-clicks an element with no app menu", () => {
    renderProviders();
    const notPrevented = fireEvent.contextMenu(screen.getByTestId("plain"));
    expect(notPrevented).toBe(false);
  });

  it.each(["r", "=", "+", "-", "_", "0", "f", "g", "p", "s", "u", "R"])(
    "should prevent the default of Ctrl+%s",
    (key) => {
      renderProviders();
      expect(keyDown({ key, ctrlKey: true })).toBe(false);
      expect(keyDown({ key, metaKey: true })).toBe(false);
    },
  );

  it.each(["c", "v", "x", "a", "z", "y", "w", "q", "m", "h"])(
    "should keep the default of Ctrl+%s",
    (key) => {
      renderProviders();
      expect(keyDown({ key, ctrlKey: true })).toBe(true);
    },
  );

  it("should keep the default of a bare reserved key", () => {
    renderProviders();
    expect(keyDown({ key: "f" })).toBe(true);
  });

  it("should stop guarding once unmounted", () => {
    const { unmount } = renderProviders();
    unmount();
    expect(keyDown({ key: "r", ctrlKey: true })).toBe(true);
    expect(fireEvent.contextMenu(document.body)).toBe(true);
  });

  it("should still open quick open if Ctrl+P fires inside the guarded shell", async () => {
    const user = userEvent.setup();
    render(
      <AppProviders>
        <SettingsProvider
          store={createInMemorySettingsStore({ ...DEFAULT_SETTINGS })}
        >
          <WorkspaceProvider tree={fixtureTree}>
            <WorkspaceLayout />
          </WorkspaceProvider>
        </SettingsProvider>
      </AppProviders>,
    );
    await screen.findByRole("region", { name: /console/i });
    await user.keyboard("{Control>}p{/Control}");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
