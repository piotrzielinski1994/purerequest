import type { UpdateController } from "@pziel/pureui";
import { log } from "@/lib/logging/log";

export function withUpdateLogging(
  controller: UpdateController,
): UpdateController {
  return {
    check: () =>
      controller
        .check()
        .then((update) => {
          if (update === null) {
            log.debug("[update] none available");
            return null;
          }
          log.info(`[update] available version=${update.version}`);
          return {
            version: update.version,
            downloadAndInstall: (onProgress: (pct: number) => void) => {
              log.info(`[update] download start version=${update.version}`);
              return update.downloadAndInstall(onProgress).catch((error) => {
                log.error(
                  `[update] failed version=${update.version} reason=${String(error)}`,
                );
                throw error;
              });
            },
            relaunch: () => {
              log.info("[update] relaunch");
              return update.relaunch();
            },
          };
        })
        .catch((error) => {
          log.warn(`[update] check failed reason=${String(error)}`);
          throw error;
        }),
  };
}
