import { describe, expect, it } from "vitest";

import { installContextMenuSuppressor } from "@/app/suppress-native-context-menu";

describe("installContextMenuSuppressor", () => {
  // behavior: a right-click anywhere has its default (the native menu) prevented.
  it("should prevent the default on a contextmenu event", () => {
    const cleanup = installContextMenuSuppressor(document);
    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });

    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    cleanup();
  });

  // behavior: after cleanup the listener no longer suppresses the native menu.
  it("should stop suppressing once cleaned up", () => {
    const cleanup = installContextMenuSuppressor(document);
    cleanup();
    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });

    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});
