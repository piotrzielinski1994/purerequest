import type { EffectiveMode } from "@pziel/pureui";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect } from "react";
import darkIcon from "@/assets/window-icon-dark.png";
import lightIcon from "@/assets/window-icon-light.png";
import { logError } from "@/lib/logging/log";

const ICONS: Record<EffectiveMode, string> = {
  dark: darkIcon,
  light: lightIcon,
};

async function applyWindowIcon(mode: EffectiveMode): Promise<void> {
  const bytes = await (await fetch(ICONS[mode])).arrayBuffer();
  await getCurrentWindow().setIcon(new Uint8Array(bytes));
}

export function useWindowIcon(mode: EffectiveMode): void {
  useEffect(() => {
    if (!isTauri()) {
      return;
    }
    applyWindowIcon(mode).catch((error) =>
      logError(`app: window icon failed mode=${mode}`, error),
    );
  }, [mode]);
}
