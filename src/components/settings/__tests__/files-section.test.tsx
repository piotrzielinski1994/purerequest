import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FilesSection } from "@/components/settings/files-section";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { SettingsProvider } from "@/lib/settings/settings-context";

function renderFiles() {
  const store = createInMemorySettingsStore();
  render(
    <SettingsProvider store={store}>
      <FilesSection />
    </SettingsProvider>,
  );
  return { store };
}

describe("FilesSection", () => {
  it("should render a path field for the theme and the shortcuts file", async () => {
    renderFiles();

    const theme = await screen.findByLabelText("Theme file");
    const shortcuts = screen.getByLabelText("Shortcuts file");

    expect(theme).toHaveValue("");
    expect(theme).toHaveAttribute("placeholder", "theme.json");
    expect(shortcuts).toHaveValue("");
    expect(shortcuts).toHaveAttribute("placeholder", "keymap.json");
  });

  it("should persist a typed path on blur", async () => {
    const user = userEvent.setup();
    const { store } = renderFiles();

    const input = await screen.findByLabelText("Theme file");
    await user.type(input, "/custom/theme.json");
    await user.tab();

    await waitFor(async () => {
      const saved = await store.load();
      expect(saved.configPaths?.theme).toBe("/custom/theme.json");
    });
  });

  it("should clear the override when the field is emptied", async () => {
    const user = userEvent.setup();
    const { store } = renderFiles();

    const theme = await screen.findByLabelText("Theme file");
    await user.type(theme, "/custom/theme.json");
    await user.tab();

    const shortcuts = screen.getByLabelText("Shortcuts file");
    await user.type(shortcuts, "/custom/keymap.json");
    await user.tab();

    await user.clear(theme);
    await user.tab();

    await waitFor(async () => {
      const saved = await store.load();
      expect(saved.configPaths?.theme).toBeUndefined();
      expect(saved.configPaths?.shortcuts).toBe("/custom/keymap.json");
    });
  });
});
