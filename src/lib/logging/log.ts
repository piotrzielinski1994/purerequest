import { createAppLog, createInvokeLogSink } from "@pziel/pureui";
import { invoke } from "@tauri-apps/api/core";

export const { log, logError, logOutcome } = createAppLog(
  createInvokeLogSink(invoke),
);
