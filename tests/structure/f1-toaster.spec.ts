// @vitest-environment node
import { describe, expect, it } from "vitest";
import { docsMatching, existing, filesMatching, readText } from "./scan";

describe("F1 purerequest uses the pureui Toaster", () => {
  // AC-012 - structure: the app copy of the sonner Toaster is gone
  it("should not keep the app sonner Toaster copy if pureui owns the Toaster", () => {
    expect(existing(["src/components/ui/sonner.tsx"])).toEqual([]);
  });

  // AC-014, TC-022 - structure: no app toast module or removed toast API is referenced
  it("should not reference an app toast module or a removed toast API if pureui owns the Toaster", () => {
    expect(
      filesMatching(
        /components\/ui\/(toast|sonner)\b|\bToastProvider\b|\buseToast\b|\bcreateHandleUpdateToastSink\b/,
      ),
    ).toEqual([]);
  });

  // AC-013 (also F2 AC-018, R1 AC-019, R4 AC-009, R5 AC-011) - structure: dependency ranges
  it("should depend on @pziel/pureui ^0.23.0 and sonner ^2.0.7 if the app consumes the 0.22 shared modules", () => {
    const pkg = JSON.parse(readText("package.json")) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies["@pziel/pureui"]).toBe("^0.23.0");
    expect(pkg.dependencies.sonner).toBe("^2.0.7");
  });

  // AC-016, TC-024 - structure: no current app doc points at an app sonner Toaster or a toast provider
  it("should not name an app sonner.tsx, ToastProvider or createHandleUpdateToastSink in the app docs if pureui owns the Toaster", () => {
    expect(
      docsMatching(
        /ui\/sonner\b|\bToastProvider\b|\bcreateHandleUpdateToastSink\b/,
      ),
    ).toEqual([]);
  });
});
