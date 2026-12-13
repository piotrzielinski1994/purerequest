import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SettingsView } from "@/components/workspace/settings-view";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import type { SettingsSection } from "@/lib/settings/settings";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { fixtureTree } from "./fixtures";

async function renderSettings(section?: SettingsSection) {
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    shortcuts: {},
    settingsSection: section,
  });
  const result = render(
    <SettingsProvider store={store}>
      <WorkspaceProvider tree={fixtureTree} initialExpandedIds={[]}>
        <SettingsView />
      </WorkspaceProvider>
    </SettingsProvider>,
  );
  await screen.findByRole("tablist", { name: /settings sections/i });
  return { store, ...result };
}

describe("SettingsView sub-tabs (AC-001)", () => {
  it("should show the Theme section by default and hide the Shortcuts body", async () => {
    await renderSettings();
    // Theme body marker (the mode selector heading/text).
    expect(screen.getByText(/choose the app appearance/i)).toBeInTheDocument();
    // Shortcuts body should not be mounted while Theme is active.
    expect(screen.queryByText(/keyboard shortcuts/i)).not.toBeInTheDocument();
  });

  it("should switch to the Files section when its tab is clicked", async () => {
    const user = userEvent.setup();
    const { store } = await renderSettings();
    await user.click(screen.getByRole("tab", { name: /files/i }));

    expect(screen.getByText(/file locations/i)).toBeInTheDocument();
    const saved = await store.load();
    expect(saved.settingsSection).toBe("files");
  });

  it("should open on the persisted Files section", async () => {
    await renderSettings("files");
    expect(screen.getByText(/file locations/i)).toBeInTheDocument();
  });

  it("should open on the persisted section (AC-002)", async () => {
    await renderSettings("shortcuts");
    expect(screen.getByText(/keyboard shortcuts/i)).toBeInTheDocument();
  });

  it("should fall back to Theme for an invalid persisted section", async () => {
    // An out-of-range value is normalised to "theme" on load.
    const store = createInMemorySettingsStore({
      ...DEFAULT_SETTINGS,
      // @ts-expect-error deliberately invalid persisted value
      settingsSection: "bogus",
    });
    render(
      <SettingsProvider store={store}>
        <WorkspaceProvider tree={fixtureTree} initialExpandedIds={[]}>
          <SettingsView />
        </WorkspaceProvider>
      </SettingsProvider>,
    );
    await screen.findByRole("tablist", { name: /settings sections/i });
    expect(screen.getByText(/choose the app appearance/i)).toBeInTheDocument();
  });
});
