import type { UpdateController } from "@pziel/pureui";
import { log } from "@/lib/logging/log";

export type UpdateProgress = {
  downloaded: number;
  total: number | null;
};

export type DeltaUpdateDeps = {
  check: () => Promise<{ version: string } | null>;
  install: () => Promise<void>;
  relaunch: () => Promise<void>;
  listenProgress: (
    onProgress: (progress: UpdateProgress) => void,
  ) => Promise<() => void>;
};

const FULL_PERCENT = 100;

export function percentOf({ downloaded, total }: UpdateProgress): number {
  if (total === null || total <= 0) {
    return 0;
  }
  return Math.min(
    FULL_PERCENT,
    Math.max(0, Math.round((downloaded / total) * FULL_PERCENT)),
  );
}

export function createDeltaUpdateController(
  deps: DeltaUpdateDeps,
): UpdateController {
  let isInstalling = false;
  return {
    check: async () => {
      const info = await deps.check();
      if (info === null) {
        return null;
      }
      return {
        version: info.version,
        downloadAndInstall: async (onProgress) => {
          if (isInstalling) {
            log.warn(
              `[update] install rejected reason=in_progress version=${info.version}`,
            );
            throw new Error("update already in progress");
          }
          isInstalling = true;
          const unlisten = await deps
            .listenProgress((progress) => onProgress(percentOf(progress)))
            .catch((error: unknown) => {
              isInstalling = false;
              throw error;
            });
          try {
            await deps.install();
          } finally {
            unlisten();
            isInstalling = false;
          }
        },
        relaunch: deps.relaunch,
      };
    },
  };
}
