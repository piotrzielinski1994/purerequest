import type { LogSinkLevel } from "@pziel/pureui";
import { logMessage } from "@/lib/logging/tauri-log-sink";

type LogLevel = "trace" | "debug" | "info" | "warn" | "error";

const sinkLevel: Record<LogLevel, LogSinkLevel> = {
  trace: "debug",
  debug: "debug",
  info: "info",
  warn: "warn",
  error: "error",
};

const consoleWriter: Record<LogLevel, (message: string) => void> = {
  trace: (message) => console.debug(message),
  debug: (message) => console.debug(message),
  info: (message) => console.info(message),
  warn: (message) => console.warn(message),
  error: (message) => console.error(message),
};

const hasTauriHost = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const write = (level: LogLevel) => (message: string) => {
  if (!hasTauriHost()) {
    consoleWriter[level](message);
    return;
  }
  try {
    logMessage(sinkLevel[level], message).catch(() => undefined);
  } catch {
    return;
  }
};

export const log: Record<LogLevel, (message: string) => void> = {
  trace: write("trace"),
  debug: write("debug"),
  info: write("info"),
  warn: write("warn"),
  error: write("error"),
};
