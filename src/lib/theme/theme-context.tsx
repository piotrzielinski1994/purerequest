import {
  APP_TOKENS,
  applyDefaults,
  applyThemeVars,
  ThemeProvider as BaseThemeProvider,
  DEFAULT_THEME_COLORS,
  type ThemeContextValue,
  useTheme as useBaseTheme,
  useThemeOptional as useBaseThemeOptional,
  useThemeToggle as useBaseThemeToggle,
} from "@pziel/pureui";
import type { ReactNode } from "react";
import { toast } from "sonner";
import type { ThemeColors } from "@/lib/settings/settings";
import { useSettings } from "@/lib/settings/settings-context";
import { useWindowIcon } from "@/lib/theme/window-icon";

const computeEffectiveColors = (colors: ThemeColors): ThemeColors =>
  applyDefaults(colors, DEFAULT_THEME_COLORS);

// Thin wrapper over pureui's generic ThemeProvider: wires this app's settings +
// color subsystem (savers, inline-var writer, defaults merge) into the shared
// provider that owns mode resolution and the `.dark` toggle.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { settings, saveThemeMode, saveThemeColors } = useSettings();
  return (
    <BaseThemeProvider<ThemeColors>
      mode={settings.theme.mode}
      colors={settings.theme.colors}
      setMode={saveThemeMode}
      setColors={saveThemeColors}
      computeEffectiveColors={computeEffectiveColors}
      applyVars={(el, m, c) => applyThemeVars(el, m, c, APP_TOKENS)}
    >
      <WindowIconSync />
      {children}
    </BaseThemeProvider>
  );
}

// Re-typed to this app's ThemeColors so the 12 call sites keep their concrete
// context type without importing pureui's generic directly.
function WindowIconSync() {
  useWindowIcon(useBaseTheme().effectiveMode);
  return null;
}

export function useTheme(): ThemeContextValue<ThemeColors> {
  return useBaseTheme<ThemeColors>();
}

export function useThemeOptional(): ThemeContextValue<ThemeColors> | null {
  return useBaseThemeOptional<ThemeColors>();
}

export function useThemeToggle(): () => void {
  return useBaseThemeToggle(toast);
}
