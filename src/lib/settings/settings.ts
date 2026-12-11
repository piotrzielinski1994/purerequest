import type { SettingsStore as GenericSettingsStore } from "@pziel/pureui";

import {
  SHORTCUT_ACTIONS,
  type ShortcutOverrides,
} from "@/lib/shortcuts/registry";
import { safeNormalize } from "@/lib/shortcuts/resolve";
import type { RequestNode } from "@/lib/workspace/model";
import type { MoveTarget } from "@/lib/workspace/move";
import { mergePanes, type PanesState } from "@/lib/workspace/pane-state";

// A session "new request" tab kept in app settings (NOT the workspace on disk) so
// an unsaved draft survives an app restart. `placement` is where it promotes into
// the tree when saved.
export type DraftTab = {
  id: string;
  request: RequestNode;
  placement: MoveTarget;
};

export type PanelLayout = Record<string, number>;

export type PanelGroupKey = "workspace" | "main" | "content";

export type ThemeMode = "light" | "dark" | "system";

export type AppTokenName =
  | "background"
  | "foreground"
  | "card"
  | "card-foreground"
  | "popover"
  | "popover-foreground"
  | "primary"
  | "primary-foreground"
  | "secondary"
  | "secondary-foreground"
  | "muted"
  | "muted-foreground"
  | "accent"
  | "accent-foreground"
  | "destructive"
  | "border"
  | "input"
  | "ring";

export type EditorTokenName =
  | "caret"
  | "selection"
  | "gutter"
  | "keyword"
  | "string"
  | "number"
  | "property"
  | "comment"
  | "invalid";

// Sparse per-mode override maps. An absent key means "use the built-in default
// for that token in that mode" (defaults live in src/lib/theme/theme-defaults).
export type ThemeColorOverrides = {
  tokens: Partial<Record<AppTokenName, string>>;
  editor: Partial<Record<EditorTokenName, string>>;
};

export type ThemeColors = {
  light: ThemeColorOverrides;
  dark: ThemeColorOverrides;
};

// The complete (non-sparse) built-in default set: every token is present in both
// modes. Assignable to ThemeColors (a full record satisfies the partial), so it
// flows into applyDefaults/diffOverrides unchanged.
export type FullThemeColorOverrides = {
  tokens: Record<AppTokenName, string>;
  editor: Record<EditorTokenName, string>;
};

export type FullThemeColors = {
  light: FullThemeColorOverrides;
  dark: FullThemeColorOverrides;
};

export type ThemeSettings = {
  mode: ThemeMode;
  colors: ThemeColors;
};

// Optional user locations for the workspace folder and the device-syncable
// config files. An absent or empty entry means the default in the app data dir
// (workspace / theme.json / keymap.json). These live in settings.json - the
// bootstrap file read before any of the others can be opened.
export type ConfigPaths = {
  workspace?: string;
  theme?: string;
  keymap?: string;
};

export type Settings = {
  version: 1;
  layouts: Partial<Record<PanelGroupKey, PanelLayout>>;
  consoleHidden: boolean;
  sidebarHidden: boolean;
  windowFullscreen: boolean;
  shortcuts: ShortcutOverrides;
  openRequestIds: string[];
  activeRequestId: string | null;
  // Unsaved "new request" draft tabs (kept across restarts; not on disk).
  draftTabs: DraftTab[];
  // Content pane layout (splits + per-pane tabs). Absent or malformed: one pane is built from
  // openRequestIds/activeRequestId, which keep mirroring the focused pane.
  panes?: PanesState;
  theme: ThemeSettings;
  configPaths: ConfigPaths;
  activeEnvironment?: string;
  // Which Settings section is shown (device-local UI state). Absent -> "theme".
  settingsSection?: SettingsSection;
};

export type SettingsSection =
  | "theme"
  | "env"
  | "shortcuts"
  | "files"
  | "updates";

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  "theme",
  "env",
  "shortcuts",
  "files",
  "updates",
];

const THEME_MODES: ThemeMode[] = ["light", "dark", "system"];

function emptyThemeColors(): ThemeColors {
  return {
    light: { tokens: {}, editor: {} },
    dark: { tokens: {}, editor: {} },
  };
}

export type SettingsStore = GenericSettingsStore<Settings>;

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  layouts: {},
  consoleHidden: false,
  sidebarHidden: false,
  windowFullscreen: false,
  shortcuts: {},
  openRequestIds: [],
  activeRequestId: null,
  draftTabs: [],
  theme: { mode: "system", colors: emptyThemeColors() },
  configPaths: {},
};

const GROUP_KEYS: PanelGroupKey[] = ["workspace", "main", "content"];

const ACTION_IDS = new Set<string>(SHORTCUT_ACTIONS.map((action) => action.id));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPanelLayout(value: unknown): value is PanelLayout {
  return (
    isRecord(value) &&
    Object.values(value).every((size) => typeof size === "number")
  );
}

function mergeLayouts(partial: unknown): Settings["layouts"] {
  if (!isRecord(partial)) {
    return DEFAULT_SETTINGS.layouts;
  }
  return Object.fromEntries(
    GROUP_KEYS.flatMap((key) => {
      const layout = partial[key];
      return isPanelLayout(layout) ? [[key, layout] as const] : [];
    }),
  ) as Settings["layouts"];
}

// A single stored hotkey (legacy model) migrates to a one-element list; a list
// keeps only the entries that normalize. An empty list is preserved as-is: it
// means the action was deliberately disabled. A value that is neither a string
// nor an array is dropped so the action falls back to its registry default.
function mergeShortcutValue(value: unknown): string[] | null {
  if (typeof value === "string") {
    const normalized = safeNormalize(value);
    return normalized === null ? null : [normalized];
  }
  if (!Array.isArray(value)) {
    return null;
  }
  return value
    .map((entry) => (typeof entry === "string" ? safeNormalize(entry) : null))
    .filter((entry): entry is string => entry !== null);
}

function mergeShortcuts(partial: unknown): ShortcutOverrides {
  if (!isRecord(partial)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(partial).flatMap(([id, value]) => {
      if (!ACTION_IDS.has(id)) {
        return [];
      }
      const merged = mergeShortcutValue(value);
      return merged === null ? [] : [[id, merged] as const];
    }),
  ) as ShortcutOverrides;
}

function mergeOpenRequestIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((id): id is string => typeof id === "string");
}

function isMoveTarget(value: unknown): value is MoveTarget {
  return (
    isRecord(value) &&
    (value.parentId === null || typeof value.parentId === "string") &&
    typeof value.index === "number"
  );
}

// A draft is tolerant-validated: only entries with a string id, a request-shaped
// object, and a MoveTarget placement survive. A malformed entry is dropped rather
// than failing the whole load.
function mergeDraftTabs(value: unknown): DraftTab[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is DraftTab => {
    if (!isRecord(entry)) {
      return false;
    }
    const request = entry.request;
    return (
      typeof entry.id === "string" &&
      isRecord(request) &&
      request.kind === "request" &&
      typeof request.id === "string" &&
      isMoveTarget(entry.placement)
    );
  });
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === "string" && THEME_MODES.includes(value as ThemeMode);
}

const APP_TOKEN_NAMES = new Set<string>([
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
]);

const EDITOR_TOKEN_NAMES = new Set<string>([
  "caret",
  "selection",
  "gutter",
  "keyword",
  "string",
  "number",
  "property",
  "comment",
  "invalid",
]);

function mergeTokenMap<K extends string>(
  value: unknown,
  known: Set<string>,
): Partial<Record<K, string>> {
  if (!isRecord(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, val]) => {
      if (!known.has(key) || typeof val !== "string") {
        return [];
      }
      return [[key, val] as const];
    }),
  ) as Partial<Record<K, string>>;
}

function mergeOverrides(value: unknown): ThemeColorOverrides {
  if (!isRecord(value)) {
    return { tokens: {}, editor: {} };
  }
  return {
    tokens: mergeTokenMap<AppTokenName>(value.tokens, APP_TOKEN_NAMES),
    editor: mergeTokenMap<EditorTokenName>(value.editor, EDITOR_TOKEN_NAMES),
  };
}

function mergeThemeColors(value: unknown): ThemeColors {
  if (!isRecord(value)) {
    return emptyThemeColors();
  }
  return {
    light: mergeOverrides(value.light),
    dark: mergeOverrides(value.dark),
  };
}

function mergeConfigPath(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function mergeConfigPaths(
  value: unknown,
  legacyWorkspace: unknown,
): ConfigPaths {
  const record = isRecord(value) ? value : {};
  const workspace =
    mergeConfigPath(record.workspace) ?? mergeConfigPath(legacyWorkspace);
  const theme = mergeConfigPath(record.theme);
  const keymap =
    mergeConfigPath(record.keymap) ?? mergeConfigPath(record.shortcuts);
  return {
    ...(workspace === undefined ? {} : { workspace }),
    ...(theme === undefined ? {} : { theme }),
    ...(keymap === undefined ? {} : { keymap }),
  };
}

function mergeTheme(defaults: ThemeSettings, partial: unknown): ThemeSettings {
  if (!isRecord(partial)) {
    return defaults;
  }
  return {
    mode: isThemeMode(partial.mode) ? partial.mode : defaults.mode,
    colors: mergeThemeColors(partial.colors),
  };
}

export function mergeSettings(defaults: Settings, partial: unknown): Settings {
  if (!isRecord(partial)) {
    return defaults;
  }
  const openRequestIds = mergeOpenRequestIds(partial.openRequestIds);
  const panes = mergePanes(partial.panes);
  const draftTabs = mergeDraftTabs(partial.draftTabs);
  const draftIds = new Set(draftTabs.map((draft) => draft.id));
  const activeRequestId =
    typeof partial.activeRequestId === "string" &&
    (openRequestIds.includes(partial.activeRequestId) ||
      draftIds.has(partial.activeRequestId))
      ? partial.activeRequestId
      : null;
  return {
    version: defaults.version,
    layouts: mergeLayouts(partial.layouts),
    consoleHidden:
      typeof partial.consoleHidden === "boolean"
        ? partial.consoleHidden
        : defaults.consoleHidden,
    sidebarHidden:
      typeof partial.sidebarHidden === "boolean"
        ? partial.sidebarHidden
        : defaults.sidebarHidden,
    windowFullscreen:
      typeof partial.windowFullscreen === "boolean"
        ? partial.windowFullscreen
        : defaults.windowFullscreen,
    shortcuts: mergeShortcuts(partial.shortcuts),
    openRequestIds,
    activeRequestId,
    draftTabs,
    ...(panes ? { panes } : {}),
    theme: mergeTheme(defaults.theme, partial.theme),
    // A top-level `workspacePath` (pre-configPaths) migrates into
    // `configPaths.workspace` unless that already holds a path.
    configPaths: mergeConfigPaths(partial.configPaths, partial.workspacePath),
    activeEnvironment:
      typeof partial.activeEnvironment === "string"
        ? partial.activeEnvironment
        : defaults.activeEnvironment,
    settingsSection: SETTINGS_SECTIONS.includes(
      partial.settingsSection as SettingsSection,
    )
      ? (partial.settingsSection as SettingsSection)
      : defaults.settingsSection,
  };
}
