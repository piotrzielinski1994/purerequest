import { Button, Input } from "@pziel/pureui";
import { useState } from "react";
import { pickConfigFile } from "@/lib/settings/config-file-picker";
import type { ConfigPaths } from "@/lib/settings/settings";
import { useSettings } from "@/lib/settings/settings-context";

type ConfigPathField = {
  kind: keyof ConfigPaths;
  label: string;
  defaultFile: string;
  description: string;
};

const FIELDS: ConfigPathField[] = [
  {
    kind: "theme",
    label: "Theme file",
    defaultFile: "theme.json",
    description: "App and editor color overrides per mode.",
  },
  {
    kind: "shortcuts",
    label: "Shortcuts file",
    defaultFile: "keymap.json",
    description: "Keyboard shortcut overrides.",
  },
];

function PathField({ field }: { field: ConfigPathField }) {
  const { settings, saveConfigPath } = useSettings();
  const saved = settings.configPaths[field.kind] ?? "";
  const [draft, setDraft] = useState(saved);

  const [lastSaved, setLastSaved] = useState(saved);
  if (lastSaved !== saved) {
    setLastSaved(saved);
    setDraft(saved);
  }

  const commit = () => {
    if (draft.trim() !== saved) {
      saveConfigPath(field.kind, draft);
    }
  };

  const browse = async () => {
    const picked = await pickConfigFile();
    if (picked === null) {
      return;
    }
    setDraft(picked);
    saveConfigPath(field.kind, picked);
  };

  return (
    <div className="flex flex-col gap-1">
      <label
        className="text-sm font-medium"
        htmlFor={`config-path-${field.kind}`}
      >
        {field.label}
      </label>
      <div className="flex items-stretch gap-2">
        <Input
          id={`config-path-${field.kind}`}
          aria-label={field.label}
          value={draft}
          placeholder={field.defaultFile}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            } else if (event.key === "Escape") {
              setDraft(saved);
            }
          }}
        />
        <Button type="button" variant="outline" onClick={browse}>
          Browse
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {field.description} Leave empty to use{" "}
        <code className="text-foreground">{field.defaultFile}</code> in the app
        data folder. Changing the path loads that file at once; a missing file
        starts from the defaults.
      </p>
    </div>
  );
}

export function FilesSection() {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-medium">Config files</h2>
        <p className="text-sm text-muted-foreground">
          Pick where each config file lives. A path may be absolute or relative
          to the app data folder.
        </p>
      </div>
      {FIELDS.map((field) => (
        <PathField key={field.kind} field={field} />
      ))}
    </section>
  );
}
