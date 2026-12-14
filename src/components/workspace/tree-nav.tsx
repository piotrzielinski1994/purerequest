import { openContextMenuOnKey as openSharedContextMenuOnKey } from "@pziel/pureui";
import { log } from "@/lib/logging/log";

export function openContextMenuOnKey(
  event: React.KeyboardEvent,
  bindings: string[],
): boolean {
  return openSharedContextMenuOnKey(event, bindings, () =>
    log.info("[layout] open context menu"),
  );
}
