import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWindowIcon } from "@/lib/theme/window-icon";

const { setIcon } = vi.hoisted(() => ({
  setIcon: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: vi.fn(),
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ setIcon }),
}));

describe("useWindowIcon", () => {
  beforeEach(() => {
    setIcon.mockClear();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(new Uint8Array([url.includes("dark") ? 1 : 2])),
      ),
    );
  });

  it("should set the window icon matching the effective theme mode", async () => {
    const { rerender } = renderHook(({ mode }) => useWindowIcon(mode), {
      initialProps: { mode: "dark" as "dark" | "light" },
    });
    await waitFor(() =>
      expect(setIcon).toHaveBeenLastCalledWith(new Uint8Array([1])),
    );

    rerender({ mode: "light" });
    await waitFor(() =>
      expect(setIcon).toHaveBeenLastCalledWith(new Uint8Array([2])),
    );
  });
});
