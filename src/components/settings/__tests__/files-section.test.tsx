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
  it("should render path fields for the workspace, the theme and the keymap", async () => {
    renderFiles();

    const workspace = await screen.findByLabelText("Workspace path");
    const theme = screen.getByLabelText("Theme file");
    const keymap = screen.getByLabelText("Keymap file");

    expect(workspace).toHaveValue("");
    expect(workspace).toHaveAttribute("placeholder", "workspace");
    expect(theme).toHaveValue("");
    expect(theme).toHaveAttribute("placeholder", "theme.json");
    expect(keymap).toHaveValue("");
    expect(keymap).toHaveAttribute("placeholder", "keymap.json");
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

  it("should persist a typed workspace path on blur", async () => {
    const user = userEvent.setup();
    const { store } = renderFiles();

    const input = await screen.findByLabelText("Workspace path");
    await user.type(input, "/custom/workspace");
    await user.tab();

    await waitFor(async () => {
      const saved = await store.load();
      expect(saved.configPaths?.workspace).toBe("/custom/workspace");
    });
  });

  it("should clear the override when the field is emptied", async () => {
    const user = userEvent.setup();
    const { store } = renderFiles();

    const theme = await screen.findByLabelText("Theme file");
    await user.type(theme, "/custom/theme.json");
    await user.tab();

    const keymap = screen.getByLabelText("Keymap file");
    await user.type(keymap, "/custom/keymap.json");
    await user.tab();

    await user.clear(theme);
    await user.tab();

    await waitFor(async () => {
      const saved = await store.load();
      expect(saved.configPaths?.theme).toBeUndefined();
      expect(saved.configPaths?.keymap).toBe("/custom/keymap.json");
    });
  });

  it("should drop the workspace path when the field is emptied", async () => {
    const user = userEvent.setup();
    const { store } = renderFiles();

    const workspace = await screen.findByLabelText("Workspace path");
    await user.type(workspace, "/custom/workspace");
    await user.tab();

    await user.clear(workspace);
    await user.tab();

    await waitFor(async () => {
      const saved = await store.load();
      expect(saved.configPaths?.workspace).toBeUndefined();
    });
  });
});
