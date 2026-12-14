import {
  createAppVersionGetter,
  createNoopWindowController,
  createSonnerUpdateToastSink,
  Toaster,
  UpdateChecker,
  UpdaterProvider,
  type WindowController,
  WindowControllerProvider,
  WindowFullscreenSync,
} from "@pziel/pureui";
import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import { toast } from "sonner";
import { isDevBrowser } from "@/lib/runtime/environment";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider, useSettings } from "@/lib/settings/settings-context";
import { createTauriSettingsStore } from "@/lib/settings/tauri-store";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { createUpdateControllerForEnv } from "@/lib/updater/update-controller-for-env";
import { createWindowController } from "@/lib/window/window-controller";
import { DEMO_WORKSPACE_PATH } from "@/lib/workspace/demo-seed";

function createSettingsStore() {
  if (isDevBrowser()) {
    return createInMemorySettingsStore({
      ...DEFAULT_SETTINGS,
      configPaths: { workspace: DEMO_WORKSPACE_PATH },
    });
  }
  return createTauriSettingsStore();
}

function createWindowControllerForEnv() {
  // Only the real Tauri host has a window to drive; the dev-browser AND the
  // jsdom test env (both non-Tauri) get the noop, so getCurrentWindow() - which
  // throws without a Tauri host - is never called outside the native build.
  return isTauri() ? createWindowController() : createNoopWindowController();
}

const getAppVersion = createAppVersionGetter({ isTauri, getVersion });

function WindowFullscreenSettingsSync({
  controller,
}: {
  controller: WindowController;
}) {
  const { settings, saveWindowFullscreen } = useSettings();
  return (
    <WindowFullscreenSync
      controller={controller}
      saved={settings.windowFullscreen}
      onSave={saveWindowFullscreen}
    />
  );
}

function RootLayout() {
  const [settingsStore] = useState(createSettingsStore);
  const [windowController] = useState(createWindowControllerForEnv);
  const [updateController] = useState(createUpdateControllerForEnv);
  const [updateToastSink] = useState(() => createSonnerUpdateToastSink(toast));

  return (
    <SettingsProvider store={settingsStore}>
      <WindowFullscreenSettingsSync controller={windowController} />
      <WindowControllerProvider controller={windowController}>
        <ThemeProvider>
          <UpdaterProvider
            controller={updateController}
            getVersion={getAppVersion}
          >
            <UpdateChecker
              controller={updateController}
              sink={updateToastSink}
            />
            <Outlet />
            <Toaster />
          </UpdaterProvider>
        </ThemeProvider>
      </WindowControllerProvider>
    </SettingsProvider>
  );
}

function NotFound() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold">404 - Not found</h1>
      <p className="text-muted-foreground">
        The page you are looking for does not exist.
      </p>
      <Link to="/" className="underline">
        Go home
      </Link>
    </div>
  );
}

export const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});
