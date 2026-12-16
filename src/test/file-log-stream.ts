import { createPluginLogStream, type LogRecord } from "@pziel/pureui";
import { vi } from "vitest";

export function createFileLogStream() {
  const file: LogRecord[] = [];
  const listeners = new Set<(record: LogRecord) => void>();
  const readHistory = vi.fn(async () => file.map((record) => ({ ...record })));
  const attachLogger = async (onRecord: (record: LogRecord) => void) => {
    listeners.add(onRecord);
    return () => {
      listeners.delete(onRecord);
    };
  };
  const write = (message: string, level: number) => {
    const record = { message, level };
    file.push(record);
    setTimeout(() => {
      listeners.forEach((listener) => {
        listener(record);
      });
    }, 0);
  };
  return {
    stream: createPluginLogStream(attachLogger, readHistory),
    write,
    readHistory,
  };
}
