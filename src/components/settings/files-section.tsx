import { Button, Input } from "@pziel/pureui";
import { type ReactNode, useState } from "react";
import {
  pickConfigFile,
  pickWorkspaceFolder,
} from "@/lib/settings/config-file-picker";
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
    kind: "keymap",
    label: "Keymap file",
    defaultFile: "keymap.json",
    description: "Keyboard shortcut overrides.",
  },
];

type PathRowProps = {
  id: string;
  label: string;
  saved: string;
  placeholder: string;
  hint: ReactNode;
  onChange: (path: string) => void;
  onBrowse: () => Promise<string | null>;
};

function PathRow({
  id,
  label,
  saved,
  placeholder,
  hint,
  onChange,
  onBrowse,
}: PathRowProps) {
  const [draft, setDraft] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  if (lastSaved !== saved) {
    setLastSaved(saved);
    setDraft(saved);
  }

  const commit = () => {
    if (draft.trim() !== saved) {
      onChange(draft);
    }
  };

  const browse = async () => {
    const picked = await onBrowse();
    if (picked === null) {
      return;
    }
    setDraft(picked);
    onChange(picked);
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="flex items-stretch gap-2">
        <Input
          id={id}
          aria-label={label}
          value={draft}
          placeholder={placeholder}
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
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function ConfigFilePathField({ field }: { field: ConfigPathField }) {
  const { settings, saveConfigPath } = useSettings();
  return (
    <PathRow
      id={`config-path-${field.kind}`}
      label={field.label}
      saved={settings.configPaths[field.kind] ?? ""}
      placeholder={field.defaultFile}
      hint={
        <>
          {field.description} Leave empty to use{" "}
          <code className="text-foreground">{field.defaultFile}</code> in the
          app data folder. Changing the path loads that file at once; a missing
          file starts from the defaults.
        </>
      }
      onChange={(path) => saveConfigPath(field.kind, path)}
      onBrowse={pickConfigFile}
    />
  );
}

function WorkspacePathField() {
  const { settings, saveWorkspacePath } = useSettings();
  return (
    <PathRow
      id="workspace-path"
      label="Workspace path"
      saved={settings.configPaths.workspace ?? ""}
      placeholder="workspace"
      hint={
        <>
          Folder that holds your requests. Leave empty to use{" "}
          <code className="text-foreground">workspace</code> in the app data
          folder. Changing the path loads that workspace at once.
        </>
      }
      onChange={saveWorkspacePath}
      onBrowse={pickWorkspaceFolder}
    />
  );
}

export function FilesSection() {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-medium">File locations</h2>
        <p className="text-sm text-muted-foreground">
          Pick where the workspace and each config file live. A path may be
          absolute or relative to the app data folder.
        </p>
      </div>
      <WorkspacePathField />
      {FIELDS.map((field) => (
        <ConfigFilePathField key={field.kind} field={field} />
      ))}
    </section>
  );
}
