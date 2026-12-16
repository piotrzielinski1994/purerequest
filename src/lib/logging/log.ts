import { createAppLog, createInvokeLogSink } from "@pziel/pureui";
import { invoke } from "@tauri-apps/api/core";
import { redact } from "@/lib/logging/redact";

export const { log, logError, logOutcome } = createAppLog(
  createInvokeLogSink(invoke),
  { redact },
);
