import { appDataDir, join } from "@tauri-apps/api/path";
import { LazyStore } from "@tauri-apps/plugin-store";
import { log } from "@/lib/logging/log";
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  type Settings,
  type SettingsStore,
} from "@/lib/settings/settings";

const SETTINGS_FILE = "settings.json";
const DEFAULT_KEYMAP_FILE = "keymap.json";
const DEFAULT_THEME_FILE = "theme.json";
const SETTINGS_KEY = "settings";
const SHORTCUTS_KEY = "shortcuts";
const THEME_COLORS_KEY = "colors";
const DEFAULT_WORKSPACE_DIR = "workspace";
const LEGACY_COLLECTION_DIR = "collection";

// The default home for a fresh install: a `workspace` subfolder of the app data
// dir (sibling to settings.json), so the workspace is writable out of the box
// without the user hand-editing settings.json. Falls back to undefined (read-only
// empty) only if the path API itself fails.
async function defaultWorkspacePath(): Promise<string | undefined> {
  return appDataDir()
    .then((dir) => join(dir, DEFAULT_WORKSPACE_DIR))
    .catch(() => undefined);
}

async function legacyDefaultWorkspacePath(): Promise<string | undefined> {
  return appDataDir()
    .then((dir) => join(dir, LEGACY_COLLECTION_DIR))
    .catch(() => undefined);
}

// A store opened at one concrete path. Paths are re-resolved on every load/save
// so a path changed in Settings switches the file the store talks to. The plugin
// resolves an absolute path as-is (a relative one against appDataDir), so a user
// can point these files at an absolute location.
type FileStore = { path: string; store: LazyStore };

function resolveConfigFile(
  override: string | undefined,
  fallback: string,
): string {
  const trimmed = override?.trim();
  return trimmed === undefined || trimmed === "" ? fallback : trimmed;
}

function openAt(current: FileStore | null, path: string): FileStore {
  return current !== null && current.path === path
    ? current
    : { path, store: new LazyStore(path) };
}

export function createTauriSettingsStore(): SettingsStore {
  const settingsStore = new LazyStore(SETTINGS_FILE);
  let keymap: FileStore | null = null;
  let theme: FileStore | null = null;

  const load = async (): Promise<Settings> => {
    const persistedSettings = await settingsStore
      .get<unknown>(SETTINGS_KEY)
      .catch(() => undefined);

    const base = mergeSettings(DEFAULT_SETTINGS, persistedSettings);

    const nextTheme = openAt(
      theme,
      resolveConfigFile(base.configPaths.theme, DEFAULT_THEME_FILE),
    );
    const nextKeymap = openAt(
      keymap,
      resolveConfigFile(base.configPaths.keymap, DEFAULT_KEYMAP_FILE),
    );
    theme = nextTheme;
    keymap = nextKeymap;

    const persistedShortcuts = await nextKeymap.store
      .get<unknown>(SHORTCUTS_KEY)
      .catch(() => undefined);
    const persistedColors = await nextTheme.store
      .get<unknown>(THEME_COLORS_KEY)
      .catch(() => undefined);

    const withShortcuts = mergeSettings(base, {
      ...base,
      shortcuts: persistedShortcuts,
    });
    const withTheme = mergeSettings(withShortcuts, {
      ...withShortcuts,
      theme: { mode: withShortcuts.theme.mode, colors: persistedColors },
    });
    const workspace = withTheme.configPaths.workspace;
    if (workspace !== undefined) {
      const legacy = await legacyDefaultWorkspacePath();
      if (legacy === undefined || workspace !== legacy) {
        return withTheme;
      }
      const migrated = await defaultWorkspacePath();
      return migrated === undefined
        ? withTheme
        : {
            ...withTheme,
            configPaths: { ...withTheme.configPaths, workspace: migrated },
          };
    }
    const defaultWorkspace = await defaultWorkspacePath();
    return defaultWorkspace === undefined
      ? withTheme
      : {
          ...withTheme,
          configPaths: {
            ...withTheme.configPaths,
            workspace: defaultWorkspace,
          },
        };
  };

  const save = async (settings: Settings): Promise<void> => {
    const { shortcuts, ...withoutShortcuts } = settings;
    const nextTheme = openAt(
      theme,
      resolveConfigFile(settings.configPaths.theme, DEFAULT_THEME_FILE),
    );
    const nextKeymap = openAt(
      keymap,
      resolveConfigFile(settings.configPaths.keymap, DEFAULT_KEYMAP_FILE),
    );
    // A path that changed since the last read must NOT be written yet: the
    // in-memory values came from the OLD file, so writing them would clobber the
    // file the user just pointed at. Skip it; the caller reloads from the new
    // location and later saves land there.
    const themeMoved = theme !== null && theme.path !== nextTheme.path;
    const keymapMoved = keymap !== null && keymap.path !== nextKeymap.path;
    theme = nextTheme;
    keymap = nextKeymap;
    // Strip the color overrides out of settings.json (they live in theme.json),
    // mirroring the keymap split - a color scheme is device-syncable on its own.
    const settingsPayload: Omit<Settings, "shortcuts"> = {
      ...withoutShortcuts,
      theme: {
        mode: settings.theme.mode,
        colors: DEFAULT_SETTINGS.theme.colors,
      },
    };
    await persist(settingsStore, SETTINGS_KEY, settingsPayload);
    if (!keymapMoved) {
      await persist(nextKeymap.store, SHORTCUTS_KEY, shortcuts);
    }
    if (!themeMoved) {
      await persist(nextTheme.store, THEME_COLORS_KEY, settings.theme.colors);
    }
  };

  return { load, save };
}

async function persist(
  store: LazyStore,
  key: string,
  value: unknown,
): Promise<void> {
  await store
    .set(key, value)
    .then(() => store.save())
    .catch((error) => {
      log.warn(
        `[settings] failed to persist key=${key} reason=${String(error)}`,
      );
    });
}
