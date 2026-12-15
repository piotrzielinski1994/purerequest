import { act, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider, useSettings } from "@/lib/settings/settings-context";
import { ThemeProvider, useThemeToggle } from "@/lib/theme/theme-context";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
  Toaster: () => null,
}));

const mockToast = vi.mocked(toast);

function stubMatchMedia(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia;
}

function Probe() {
  const toggle = useThemeToggle();
  const { settings } = useSettings();
  return (
    <button type="button" onClick={toggle}>
      {settings.theme.mode}
    </button>
  );
}

afterEach(() => {
  document.documentElement.classList.remove("dark");
  mockToast.mockClear();
});

describe("useThemeToggle", () => {
  it("should cycle light, dark, system, light with one toast per step if toggled three times", async () => {
    stubMatchMedia(false);
    const store = createInMemorySettingsStore({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, mode: "light" },
    });
    render(
      <SettingsProvider store={store}>
        <ThemeProvider>
          <Probe />
        </ThemeProvider>
      </SettingsProvider>,
    );
    const button = await screen.findByRole("button", { name: "light" });

    act(() => button.click());
    await screen.findByRole("button", { name: "dark" });
    await waitFor(() =>
      expect(document.documentElement.classList.contains("dark")).toBe(true),
    );
    act(() => screen.getByRole("button").click());
    await screen.findByRole("button", { name: "system" });
    act(() => screen.getByRole("button").click());
    await screen.findByRole("button", { name: "light" });

    expect(mockToast.mock.calls.map((c) => String(c[0]))).toEqual([
      "Theme: Dark",
      "Theme: System (light)",
      "Theme: Light",
    ]);
  });
});
