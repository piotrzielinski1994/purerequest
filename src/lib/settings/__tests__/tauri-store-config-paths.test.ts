import { beforeEach, describe, expect, it, vi } from "vitest";

// The Tauri adapter lets the user point the theme and keymap files at any path
// (Settings -> Files). Paths are re-resolved on every load/save; the default
// files (theme.json / keymap.json) are used when no override is set.

type FakeStore = {
  path: string;
  data: Map<string, unknown>;
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
};

const stores = new Map<string, FakeStore>();

function makeFakeStore(path: string): FakeStore {
  const data = new Map<string, unknown>();
  return {
    path,
    data,
    get: vi.fn((key: string) => Promise.resolve(data.get(key))),
    set: vi.fn((key: string, value: unknown) => {
      data.set(key, value);
      return Promise.resolve();
    }),
    save: vi.fn(() => Promise.resolve()),
  };
}

vi.mock("@tauri-apps/plugin-store", () => ({
  LazyStore: class {
    constructor(path: string) {
      const fake = stores.get(path) ?? makeFakeStore(path);
      stores.set(path, fake);
      return fake as unknown as object;
    }
  },
}));

import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings/settings";
import { createTauriSettingsStore } from "@/lib/settings/tauri-store";

const SETTINGS_FILE = "settings.json";
const THEME_FILE = "theme.json";
const KEYMAP_FILE = "keymap.json";
const CUSTOM_THEME = "/custom/theme.json";
const CUSTOM_KEYMAP = "/custom/keymap.json";

function ensureStore(path: string): FakeStore {
  const existing = stores.get(path);
  if (existing) {
    return existing;
  }
  const created = makeFakeStore(path);
  stores.set(path, created);
  return created;
}

const seededColors: Settings["theme"]["colors"] = {
  light: { tokens: { primary: "oklch(0.55 0.22 27)" }, editor: {} },
  dark: { tokens: {}, editor: { string: "oklch(0.74 0.15 60)" } },
};

beforeEach(() => {
  stores.clear();
});

describe("createTauriSettingsStore configurable config paths (load)", () => {
  it("should read theme colors and shortcuts from the configured paths", async () => {
    ensureStore(SETTINGS_FILE).data.set("settings", {
      ...DEFAULT_SETTINGS,
      configPaths: { theme: CUSTOM_THEME, shortcuts: CUSTOM_KEYMAP },
    });
    ensureStore(CUSTOM_THEME).data.set("colors", seededColors);
    ensureStore(CUSTOM_KEYMAP).data.set("shortcuts", {
      "toggle-console": ["Mod+J"],
    });

    const loaded = await createTauriSettingsStore().load();

    expect(loaded.configPaths).toEqual({
      theme: CUSTOM_THEME,
      shortcuts: CUSTOM_KEYMAP,
    });
    expect(loaded.theme.colors).toEqual(seededColors);
    expect(loaded.shortcuts).toEqual({ "toggle-console": ["Mod+J"] });
  });

  it("should fall back to the default files when no path is configured", async () => {
    ensureStore(THEME_FILE).data.set("colors", seededColors);
    ensureStore(KEYMAP_FILE).data.set("shortcuts", {
      "toggle-console": ["Mod+J"],
    });

    const loaded = await createTauriSettingsStore().load();

    expect(loaded.theme.colors).toEqual(seededColors);
    expect(loaded.shortcuts).toEqual({ "toggle-console": ["Mod+J"] });
  });

  it("should start from the defaults when the configured file does not exist", async () => {
    ensureStore(SETTINGS_FILE).data.set("settings", {
      ...DEFAULT_SETTINGS,
      configPaths: { theme: CUSTOM_THEME, shortcuts: CUSTOM_KEYMAP },
    });

    const loaded = await createTauriSettingsStore().load();

    expect(loaded.theme.colors).toEqual(DEFAULT_SETTINGS.theme.colors);
    expect(loaded.shortcuts).toEqual({});
  });
});

describe("createTauriSettingsStore configurable config paths (save)", () => {
  it("should write colors and shortcuts into the configured files", async () => {
    ensureStore(SETTINGS_FILE).data.set("settings", {
      ...DEFAULT_SETTINGS,
      configPaths: { theme: CUSTOM_THEME, shortcuts: CUSTOM_KEYMAP },
    });
    const store = createTauriSettingsStore();
    await store.load();

    await store.save({
      ...DEFAULT_SETTINGS,
      theme: { mode: "dark", colors: seededColors },
      shortcuts: { "toggle-console": ["Mod+J"] },
      configPaths: { theme: CUSTOM_THEME, shortcuts: CUSTOM_KEYMAP },
    });

    expect(ensureStore(CUSTOM_THEME).data.get("colors")).toEqual(seededColors);
    expect(ensureStore(CUSTOM_KEYMAP).data.get("shortcuts")).toEqual({
      "toggle-console": ["Mod+J"],
    });
    expect(ensureStore(THEME_FILE).set).not.toHaveBeenCalled();
  });

  it("should persist the paths themselves in settings.json", async () => {
    const store = createTauriSettingsStore();

    await store.save({
      ...DEFAULT_SETTINGS,
      configPaths: { theme: CUSTOM_THEME, shortcuts: CUSTOM_KEYMAP },
    });

    const persisted = ensureStore(SETTINGS_FILE).data.get("settings") as
      | Settings
      | undefined;
    expect(persisted?.configPaths).toEqual({
      theme: CUSTOM_THEME,
      shortcuts: CUSTOM_KEYMAP,
    });
  });

  it("should not overwrite the newly chosen file when the path changes", async () => {
    const store = createTauriSettingsStore();
    await store.load();

    const custom = ensureStore(CUSTOM_THEME);
    custom.data.set("colors", seededColors);
    custom.set.mockClear();

    await store.save({
      ...DEFAULT_SETTINGS,
      theme: { mode: "dark", colors: DEFAULT_SETTINGS.theme.colors },
      configPaths: { theme: CUSTOM_THEME },
    });

    // The switching save must leave the target file untouched...
    expect(custom.set).not.toHaveBeenCalled();
    expect(custom.data.get("colors")).toEqual(seededColors);

    // ...and the reload must pick up its content.
    const loaded = await store.load();
    expect(loaded.theme.colors).toEqual(seededColors);
  });
});
