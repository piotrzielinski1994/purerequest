import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { log } from "@/lib/logging/log";
import {
  type ConfigPaths,
  DEFAULT_SETTINGS,
  type DraftTab,
  type PanelGroupKey,
  type PanelLayout,
  type Settings,
  type SettingsSection,
  type SettingsStore,
  type ThemeColors,
  type ThemeMode,
} from "@/lib/settings/settings";
import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
} from "@/lib/shortcuts/registry";
import { resolveShortcuts, safeNormalize } from "@/lib/shortcuts/resolve";
import type { PanesState } from "@/lib/workspace/pane-state";

type SettingsContextValue = {
  settings: Settings;
  saveLayout: (group: PanelGroupKey, layout: PanelLayout) => void;
  saveConsoleHidden: (hidden: boolean) => void;
  saveSidebarHidden: (hidden: boolean) => void;
  saveWindowFullscreen: (fullscreen: boolean) => void;
  saveWorkspacePath: (path: string) => void;
  addShortcut: (id: ShortcutActionId, hotkey: string) => void;
  removeShortcut: (id: ShortcutActionId, hotkey: string) => void;
  replaceShortcut: (
    id: ShortcutActionId,
    oldHotkey: string,
    newHotkey: string,
  ) => void;
  overwriteShortcut: (
    id: ShortcutActionId,
    hotkey: string,
    oldHotkey?: string,
  ) => void;
  resetShortcut: (id: ShortcutActionId) => void;
  saveOpenTabs: (
    openRequestIds: string[],
    activeRequestId: string | null,
  ) => void;
  saveDraftTabs: (draftTabs: DraftTab[]) => void;
  savePanes: (panes: PanesState) => void;
  saveActiveEnvironment: (name: string | null) => void;
  saveSettingsSection: (section: SettingsSection) => void;
  saveThemeMode: (mode: ThemeMode) => void;
  saveThemeColors: (colors: ThemeColors) => void;
  saveConfigPath: (kind: keyof ConfigPaths, path: string) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

type SettingsProviderProps = {
  store: SettingsStore;
  children: ReactNode;
};

export function SettingsProvider({ store, children }: SettingsProviderProps) {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let isMounted = true;
    store.load().then((loaded) => {
      if (isMounted) {
        setSettings(loaded);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [store]);

  // Compose off the CURRENT state (functional updater) so two saves in the same
  // tick chain instead of both reading the pre-render value and clobbering each
  // other (e.g. saveOpenTabs + saveDraftTabs on draft create). store.save runs
  // inside the updater with the freshly-composed value.
  const update = useCallback(
    (mutate: (base: Settings) => Settings) => {
      setSettings((current) => {
        const next = mutate(current ?? DEFAULT_SETTINGS);
        store.save(next);
        return next;
      });
    },
    [store],
  );

  const saveLayout = useCallback(
    (group: PanelGroupKey, layout: PanelLayout) =>
      update((base) => ({
        ...base,
        layouts: { ...base.layouts, [group]: layout },
      })),
    [update],
  );

  const saveConsoleHidden = useCallback(
    (hidden: boolean) => {
      log.info(`[layout] console hidden=${hidden}`);
      update((base) => ({ ...base, consoleHidden: hidden }));
    },
    [update],
  );

  const saveSidebarHidden = useCallback(
    (hidden: boolean) => {
      log.info(`[layout] sidebar hidden=${hidden}`);
      update((base) => ({ ...base, sidebarHidden: hidden }));
    },
    [update],
  );

  const saveWindowFullscreen = useCallback(
    (fullscreen: boolean) => {
      log.info(`[window] fullscreen=${fullscreen}`);
      update((base) => ({ ...base, windowFullscreen: fullscreen }));
    },
    [update],
  );

  // An emptied field clears the override so the default app-data workspace (and
  // the loader's reload on the new value) applies again.
  const saveWorkspacePath = useCallback(
    (path: string) => {
      const trimmed = path.trim();
      log.info(
        `[settings] workspace path=${JSON.stringify(trimmed || "default")}`,
      );
      update((base) => ({
        ...base,
        configPaths: {
          ...base.configPaths,
          workspace: trimmed === "" ? undefined : trimmed,
        },
      }));
    },
    [update],
  );

  // Append a binding to the action's effective list (seeded from the registry
  // default when no override exists yet), normalized + de-duplicated. An invalid
  // hotkey or a duplicate is a no-op.
  const addShortcut = useCallback(
    (id: ShortcutActionId, hotkey: string) => {
      log.info(`[shortcuts] add action=${id} binding=${hotkey}`);
      update((base) => {
        const normalized = safeNormalize(hotkey);
        if (normalized === null) {
          return base;
        }
        const current = resolveShortcuts(base.shortcuts)[id];
        if (current.includes(normalized)) {
          return base;
        }
        return {
          ...base,
          shortcuts: { ...base.shortcuts, [id]: [...current, normalized] },
        };
      });
    },
    [update],
  );

  // Drop one binding from the action's effective list. Removing the last one
  // leaves an empty list - the action is disabled (distinct from "no override").
  const removeShortcut = useCallback(
    (id: ShortcutActionId, hotkey: string) => {
      log.info(`[shortcuts] remove action=${id} binding=${hotkey}`);
      update((base) => {
        const normalized = safeNormalize(hotkey) ?? hotkey;
        const current = resolveShortcuts(base.shortcuts)[id];
        return {
          ...base,
          shortcuts: {
            ...base.shortcuts,
            [id]: current.filter((binding) => binding !== normalized),
          },
        };
      });
    },
    [update],
  );

  // Swap one binding for another in place (preserving its slot), normalized +
  // de-duplicated. A no-op when the new hotkey is invalid or the old one is not
  // actually bound to the action.
  const replaceShortcut = useCallback(
    (id: ShortcutActionId, oldHotkey: string, newHotkey: string) => {
      log.info(
        `[shortcuts] replace action=${id} from=${oldHotkey} binding=${newHotkey}`,
      );
      update((base) => {
        const normalizedNew = safeNormalize(newHotkey);
        if (normalizedNew === null) {
          return base;
        }
        const normalizedOld = safeNormalize(oldHotkey) ?? oldHotkey;
        const current = resolveShortcuts(base.shortcuts)[id];
        if (!current.includes(normalizedOld)) {
          return base;
        }
        const swapped = current.map((binding) =>
          binding === normalizedOld ? normalizedNew : binding,
        );
        return {
          ...base,
          shortcuts: {
            ...base.shortcuts,
            [id]: swapped.filter(
              (binding, index) => swapped.indexOf(binding) === index,
            ),
          },
        };
      });
    },
    [update],
  );

  // Bind a hotkey to an action and free it from EVERY other action in the same
  // write, so a rebind never leaves the combo owned twice. With `oldHotkey` the
  // binding is swapped in place (chip edit), otherwise it is appended (Add).
  // An action losing its last binding ends up disabled (`[]`), never back on the
  // default it was just robbed of.
  const overwriteShortcut = useCallback(
    (id: ShortcutActionId, hotkey: string, oldHotkey?: string) => {
      log.info(
        `[shortcuts] overwrite action=${id} binding=${hotkey}${oldHotkey === undefined ? "" : ` from=${oldHotkey}`}`,
      );
      update((base) => {
        const normalized = safeNormalize(hotkey);
        if (normalized === null) {
          return base;
        }
        const effective = resolveShortcuts(base.shortcuts);
        const current = effective[id];
        const normalizedOld =
          oldHotkey === undefined
            ? null
            : (safeNormalize(oldHotkey) ?? oldHotkey);
        const next =
          normalizedOld !== null && current.includes(normalizedOld)
            ? current.map((binding) =>
                binding === normalizedOld ? normalized : binding,
              )
            : [...current, normalized];
        const shortcuts = { ...base.shortcuts };
        for (const action of SHORTCUT_ACTIONS) {
          if (action.id === id) {
            continue;
          }
          const bindings = effective[action.id];
          if (bindings.includes(normalized)) {
            shortcuts[action.id] = bindings.filter(
              (binding) => binding !== normalized,
            );
          }
        }
        shortcuts[id] = next.filter(
          (binding, index) => next.indexOf(binding) === index,
        );
        return { ...base, shortcuts };
      });
    },
    [update],
  );

  const resetShortcut = useCallback(
    (id: ShortcutActionId) => {
      log.info(`[shortcuts] reset action=${id}`);
      update((base) => ({
        ...base,
        shortcuts: Object.fromEntries(
          Object.entries(base.shortcuts).filter(([key]) => key !== id),
        ),
      }));
    },
    [update],
  );

  const saveOpenTabs = useCallback(
    (openRequestIds: string[], activeRequestId: string | null) =>
      update((base) => ({ ...base, openRequestIds, activeRequestId })),
    [update],
  );

  const saveDraftTabs = useCallback(
    (draftTabs: DraftTab[]) => update((base) => ({ ...base, draftTabs })),
    [update],
  );

  const savePanes = useCallback(
    (panes: PanesState) => update((base) => ({ ...base, panes })),
    [update],
  );

  const saveActiveEnvironment = useCallback(
    (name: string | null) =>
      update((base) => ({
        ...base,
        activeEnvironment: name ?? undefined,
      })),
    [update],
  );

  const saveSettingsSection = useCallback(
    (section: SettingsSection) =>
      update((base) => ({ ...base, settingsSection: section })),
    [update],
  );

  const saveThemeMode = useCallback(
    (mode: ThemeMode) => {
      log.info(`[settings] theme mode=${mode}`);
      update((base) => ({ ...base, theme: { ...base.theme, mode } }));
    },
    [update],
  );

  const saveThemeColors = useCallback(
    (colors: ThemeColors) => {
      log.debug("[settings] theme colors changed");
      update((base) => ({ ...base, theme: { ...base.theme, colors } }));
    },
    [update],
  );

  // A config-file path change is saved, then everything is re-read from the new
  // locations (an absent file falls back to the defaults). The Tauri adapter
  // deliberately does NOT write the newly chosen file on this save, so pointing
  // at an existing file loads its content instead of overwriting it.
  const saveConfigPath = useCallback(
    (kind: keyof ConfigPaths, path: string) => {
      const trimmed = path.trim();
      log.info(
        `[settings] config path key=${kind} path=${JSON.stringify(trimmed || "default")}`,
      );
      setSettings((current) => {
        const base = current ?? DEFAULT_SETTINGS;
        const next: Settings = {
          ...base,
          configPaths: {
            ...base.configPaths,
            [kind]: trimmed === "" ? undefined : trimmed,
          },
        };
        store
          .save(next)
          .then(() => store.load())
          .then(setSettings)
          .catch(() => undefined);
        return next;
      });
    },
    [store],
  );

  const value = useMemo<SettingsContextValue | null>(
    () =>
      settings === null
        ? null
        : {
            settings,
            saveLayout,
            saveConsoleHidden,
            saveSidebarHidden,
            saveWindowFullscreen,
            saveWorkspacePath,
            addShortcut,
            removeShortcut,
            replaceShortcut,
            overwriteShortcut,
            resetShortcut,
            saveOpenTabs,
            saveDraftTabs,
            savePanes,
            saveActiveEnvironment,
            saveSettingsSection,
            saveThemeMode,
            saveThemeColors,
            saveConfigPath,
          },
    [
      settings,
      saveLayout,
      saveConsoleHidden,
      saveSidebarHidden,
      saveWindowFullscreen,
      saveWorkspacePath,
      addShortcut,
      removeShortcut,
      replaceShortcut,
      overwriteShortcut,
      resetShortcut,
      saveOpenTabs,
      saveDraftTabs,
      savePanes,
      saveActiveEnvironment,
      saveSettingsSection,
      saveThemeMode,
      saveThemeColors,
      saveConfigPath,
    ],
  );

  if (value === null) {
    return null;
  }

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return value;
}

// The current shortcut overrides, or an empty map when no SettingsProvider is
// mounted. Lets keyboard-shortcut consumers (sidebar tree, tab bar) resolve
// effective bindings and fall back to registry defaults outside a provider,
// instead of hard-crashing - the shortcuts are a progressive enhancement.
export function useShortcutOverrides(): Settings["shortcuts"] {
  return useContext(SettingsContext)?.settings.shortcuts ?? {};
}
