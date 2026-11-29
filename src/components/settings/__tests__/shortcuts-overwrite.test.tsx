import { formatForDisplay, HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ShortcutSettings } from "@/components/workspace/settings-view";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  type Settings,
  type SettingsStore,
} from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import {
  SHORTCUT_ACTIONS,
  type ShortcutOverrides,
} from "@/lib/shortcuts/registry";

// The render site is the real one: a recording that clashes with another action
// must prompt instead of being blocked, then hand the binding over on confirm.

const TOGGLE_CONSOLE = SHORTCUT_ACTIONS.find((a) => a.id === "toggle-console")!;
const CLOSE_REQUEST = SHORTCUT_ACTIONS.find((a) => a.id === "close-request")!;

function renderSettings(overrides: ShortcutOverrides = {}) {
  const seeded: Settings = { ...DEFAULT_SETTINGS, shortcuts: overrides };
  const inner = createInMemorySettingsStore(seeded);
  const saveSpy = vi.fn(inner.save);
  const store: SettingsStore = { load: inner.load, save: saveSpy };

  const result = render(
    <HotkeysProvider>
      <SettingsProvider store={store}>
        <ShortcutSettings />
      </SettingsProvider>
    </HotkeysProvider>,
  );

  return { ...result, saveSpy };
}

async function recordConflictOnAdd(user: ReturnType<typeof userEvent.setup>) {
  const addButton = await screen.findByRole("button", {
    name: new RegExp(`add shortcut for ${TOGGLE_CONSOLE.name}`, "i"),
  });
  await user.click(addButton);
  // close-request owns Mod+W by default -> conflict.
  await user.keyboard("{Control>}w{/Control}");
}

describe("ShortcutSettings overwrite", () => {
  it("should ask before taking a combo that another action owns", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings();

    await recordConflictOnAdd(user);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(new RegExp(CLOSE_REQUEST.name, "i"));
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("should hand the combo over if the overwrite is confirmed", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings();

    await recordConflictOnAdd(user);
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: /reassign/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    const persisted = saveSpy.mock.calls.at(-1)![0];
    expect(persisted.shortcuts["toggle-console"]).toEqual(["Mod+J", "Mod+W"]);
    // Its only binding was taken, so the owner is left disabled rather than
    // falling back to the same (now conflicting) default.
    expect(persisted.shortcuts["close-request"]).toEqual([]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("should keep everything untouched if the overwrite is cancelled", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings();

    await recordConflictOnAdd(user);
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(saveSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText(formatForDisplay("Mod+J"))).toBeInTheDocument();
  });

  it("should swap the edited binding for a conflicting combo if confirmed", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings({ "toggle-console": ["Mod+J"] });

    const chip = await screen.findByRole("button", {
      name: `Edit ${formatForDisplay("Mod+J")} for ${TOGGLE_CONSOLE.name}`,
    });
    await user.click(chip);
    await user.keyboard("{Control>}w{/Control}");

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /reassign/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    const persisted = saveSpy.mock.calls.at(-1)![0];
    expect(persisted.shortcuts["toggle-console"]).toEqual(["Mod+W"]);
    expect(persisted.shortcuts["close-request"]).toEqual([]);
  });
});
