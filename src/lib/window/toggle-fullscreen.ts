import type { WindowController } from "@pziel/pureui";
import { log } from "@/lib/logging/log";

export async function toggleFullscreen(controller: WindowController) {
  const next = !(await controller.isFullscreen());
  log.info(`[window] toggle fullscreen=${next}`);
  await controller.setFullscreen(next);
}
