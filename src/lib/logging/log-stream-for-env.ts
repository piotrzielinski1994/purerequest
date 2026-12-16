import {
  createNoopLogStream,
  createPluginLogStream,
  type LogRecord,
  type LogStream,
} from "@pziel/pureui";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { attachLogger } from "@tauri-apps/plugin-log";

export function createLogStreamForEnv(): LogStream {
  return isTauri()
    ? createPluginLogStream(attachLogger, () =>
        invoke<LogRecord[]>("read_launch_log"),
      )
    : createNoopLogStream();
}
