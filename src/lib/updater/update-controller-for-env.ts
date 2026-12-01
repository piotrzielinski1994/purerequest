import {
  createNoopUpdateController,
  type UpdateController,
} from "@pziel/pureui";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { relaunch } from "@tauri-apps/plugin-process";
import {
  createDeltaUpdateController,
  type DeltaUpdateDeps,
  type UpdateProgress,
} from "@/lib/updater/delta-controller";
import { withUpdateLogging } from "@/lib/updater/update-logging";

export function createUpdateControllerForEnv(): UpdateController {
  if (!isTauri()) {
    return createNoopUpdateController();
  }
  return withUpdateLogging(
    createDeltaUpdateController({
      check: () =>
        invoke<Awaited<ReturnType<DeltaUpdateDeps["check"]>>>("update_check"),
      install: () => invoke<void>("update_install"),
      relaunch,
      listenProgress: (onProgress) =>
        listen<UpdateProgress>("update-progress", (event) =>
          onProgress(event.payload),
        ),
    }),
  );
}
