import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ScrollArea,
  ShortcutsSection,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  UpdatesSection,
  useUpdater,
} from "@pziel/pureui";
import { formatForDisplay } from "@tanstack/react-hotkeys";
import { useState } from "react";
import { toast } from "sonner";
import { EnvSection } from "@/components/settings/env-section";
import { FilesSection } from "@/components/settings/files-section";
import { ThemeSection } from "@/components/settings/theme-section";
import {
  PANE_TABS_LIST,
  PANE_TABS_TRIGGER,
} from "@/components/workspace/pane-tabs";
import {
  SETTINGS_SECTIONS,
  type SettingsSection,
} from "@/lib/settings/settings";
import { useSettings } from "@/lib/settings/settings-context";
import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
} from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";
import { createSonnerUpdateToastSink } from "@/lib/updater/update-toast-sink";

// A recording that clashes with another action is not rejected: it is held here
// until the user confirms taking the combo away from its current owner.
type PendingOverwrite = {
  id: ShortcutActionId;
  hotkey: string;
  oldHotkey?: string;
  owner: ShortcutActionId;
};

function actionName(id: ShortcutActionId): string {
  return SHORTCUT_ACTIONS.find((action) => action.id === id)?.name ?? id;
}

export function ShortcutSettings() {
  const {
    settings,
    addShortcut,
    removeShortcut,
    replaceShortcut,
    overwriteShortcut,
    resetShortcut,
  } = useSettings();
  const effective = resolveShortcuts(settings.shortcuts);
  const [pending, setPending] = useState<PendingOverwrite | null>(null);

  // The section's own conflict check is turned off (it would block the write
  // outright); the app asks instead and applies both halves on confirm.
  const add = (id: ShortcutActionId, hotkey: string) => {
    const owner = findConflict(hotkey, id, effective);
    if (owner === null) {
      addShortcut(id, hotkey);
      return;
    }
    setPending({ id, hotkey, owner });
  };

  const replace = (
    id: ShortcutActionId,
    oldHotkey: string,
    newHotkey: string,
  ) => {
    const owner = findConflict(newHotkey, id, effective);
    if (owner === null) {
      replaceShortcut(id, oldHotkey, newHotkey);
      return;
    }
    setPending({ id, hotkey: newHotkey, oldHotkey, owner });
  };

  const confirmOverwrite = () => {
    if (pending === null) {
      return;
    }
    overwriteShortcut(pending.id, pending.hotkey, pending.oldHotkey);
    setPending(null);
  };

  return (
    <>
      <ShortcutsSection
        actions={SHORTCUT_ACTIONS}
        effective={effective}
        overrides={settings.shortcuts}
        store={{
          add,
          remove: removeShortcut,
          replace,
          reset: resetShortcut,
        }}
        findConflict={() => null}
        help={
          <>
            Press Add and type a combination to bind it; an action can have
            several. Remove the × on a binding to drop it (removing the last one
            disables the action). Escape cancels recording, so it cannot be
            assigned. A combo already used by another action can be taken over
            after confirming.
          </>
        }
      />
      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
          }
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Shortcut already in use</DialogTitle>
            <DialogDescription>
              {pending === null
                ? ""
                : `${formatForDisplay(pending.hotkey)} is bound to ${actionName(
                    pending.owner,
                  )}. Reassign it to ${actionName(pending.id)}?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={confirmOverwrite}>
              Reassign
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// The Settings content: a section sub-bar (Theme / Env / Shortcuts) mirroring the
// request-pane tab strip, with the active section persisted per-installation. The
// sub-bar is fixed; each section owns its own fill/scroll (like the folder pane's
// tabs) so a long section body can never push the bar off-screen.
export function SettingsView() {
  const { settings, saveSettingsSection } = useSettings();
  const { controller, getVersion } = useUpdater();
  const [sink] = useState(createSonnerUpdateToastSink);
  const stored = settings.settingsSection;
  // Coerce any stale/invalid persisted value to the first section.
  const section: SettingsSection =
    stored && SETTINGS_SECTIONS.includes(stored) ? stored : "theme";

  return (
    <Tabs
      value={section}
      onValueChange={(next) => saveSettingsSection(next as SettingsSection)}
      className="flex h-full flex-col gap-0"
    >
      <div className="flex h-10.25 items-stretch overflow-x-auto border-b bg-muted/30">
        <TabsList aria-label="Settings sections" className={PANE_TABS_LIST}>
          <TabsTrigger value="theme" className={PANE_TABS_TRIGGER}>
            Theme
          </TabsTrigger>
          <TabsTrigger value="env" className={PANE_TABS_TRIGGER}>
            Env
          </TabsTrigger>
          <TabsTrigger value="shortcuts" className={PANE_TABS_TRIGGER}>
            Shortcuts
          </TabsTrigger>
          <TabsTrigger value="files" className={PANE_TABS_TRIGGER}>
            Files
          </TabsTrigger>
          <TabsTrigger value="updates" className={PANE_TABS_TRIGGER}>
            Updates
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="theme" className="min-h-0 flex-1">
        <ThemeSection />
      </TabsContent>
      <TabsContent value="env" className="min-h-0 flex-1">
        <EnvSection />
      </TabsContent>
      <TabsContent value="shortcuts" className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="max-w-3xl p-6">
            <ShortcutSettings />
          </div>
        </ScrollArea>
      </TabsContent>
      <TabsContent value="files" className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="max-w-3xl p-6">
            <FilesSection />
          </div>
        </ScrollArea>
      </TabsContent>
      <TabsContent value="updates" className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="max-w-3xl p-6">
            <UpdatesSection
              controller={controller}
              getVersion={getVersion}
              sink={sink}
              notify={{ info: toast, error: toast }}
            />
          </div>
        </ScrollArea>
      </TabsContent>
    </Tabs>
  );
}
