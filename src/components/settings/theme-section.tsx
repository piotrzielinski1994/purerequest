import {
  APP_TOKENS,
  applyDefaults,
  DEFAULT_THEME_COLORS,
  diffOverrides,
  EDITOR_TOKENS,
  parseThemeColors,
  ThemeModePicker,
} from "@pziel/pureui";
import { RawJsonEditor } from "@/components/workspace/config-editor";
import { themeColorsJsonSchema } from "@/lib/config-schema/json-schemas";
import { useSettings } from "@/lib/settings/settings-context";

function ColorEditor() {
  const { settings, saveThemeColors } = useSettings();
  const effective = applyDefaults(settings.theme.colors, DEFAULT_THEME_COLORS);

  return (
    <RawJsonEditor
      id="theme-colors"
      saved={JSON.stringify(effective, null, 2)}
      parse={(text) => parseThemeColors(text)}
      onSave={(parsed) =>
        saveThemeColors(
          diffOverrides(
            parsed,
            DEFAULT_THEME_COLORS,
            APP_TOKENS,
            EDITOR_TOKENS,
          ),
        )
      }
      commit={(_parsed, tree) => tree}
      schema={themeColorsJsonSchema}
    />
  );
}

// Fills the section body: fixed top matter (mode + copy), then the color editor
// grows to consume the rest of the height (no fixed cap - matches the request/
// folder editors that fill their pane).
export function ThemeSection() {
  const { settings, saveThemeMode } = useSettings();
  const mode = settings.theme.mode;

  return (
    <section className="flex h-full min-h-0 flex-col gap-1 p-6">
      <h2 className="text-lg font-medium">Theme</h2>
      <p className="text-sm text-muted-foreground">
        Choose the app appearance, or follow your OS preference.
      </p>
      <ThemeModePicker
        value={mode}
        onValueChange={saveThemeMode}
        className="mt-2"
      />
      <p className="mt-4 text-sm text-muted-foreground">
        Customize colors per mode. Each token shows its current value; edit a
        value to override it, or set it back to the default to clear the
        override. Save with the save shortcut.
      </p>
      <div className="mt-2 min-h-0 flex-1 border border-border">
        <ColorEditor />
      </div>
    </section>
  );
}
