import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS, type ThemeMode } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider, useTheme } from "@/lib/theme/theme-context";

// Stage 1 — Themes feature. The ThemeProvider mounts INSIDE a SettingsProvider,
// reads settings.theme.mode, and as a side effect toggles the `dark` class on
// document.documentElement for the effective mode. Under "system" it follows a
// stubbed matchMedia and reacts live to a dispatched `change` event (AC-003).

// jsdom has no matchMedia — install a controllable stub per test.
type MediaListener = (event: { matches: boolean }) => void;

function stubMatchMedia(initialMatches: boolean) {
  const listeners = new Set<MediaListener>();
  const mql = {
    matches: initialMatches,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (_type: string, listener: MediaListener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: MediaListener) => {
      listeners.delete(listener);
    },
    // legacy API some implementations call
    addListener: (listener: MediaListener) => listeners.add(listener),
    removeListener: (listener: MediaListener) => listeners.delete(listener),
    dispatchEvent: () => true,
  };

  window.matchMedia = ((query: string) => {
    void query;
    return mql;
  }) as unknown as typeof window.matchMedia;

  return {
    /** Flip the OS preference and fire a `change` to all subscribers. */
    setPrefersDark(matches: boolean) {
      mql.matches = matches;
      for (const listener of listeners) {
        listener({ matches });
      }
    },
  };
}

// Reads the resolved effective mode through context so we can assert it too.
function ThemeProbe() {
  const { mode, effectiveMode } = useTheme();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="effective-mode">{effectiveMode}</span>
    </div>
  );
}

function renderWithMode(mode: ThemeMode) {
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    theme: { ...DEFAULT_SETTINGS.theme, mode },
  });

  return render(
    <SettingsProvider store={store}>
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    </SettingsProvider>,
  );
}

afterEach(() => {
  document.documentElement.classList.remove("dark");
  // @ts-expect-error — clean the stub so a later suite re-stubs from scratch.
  delete window.matchMedia;
});

describe("ThemeProvider", () => {
  // AC-002 — side-effect-contract
  it("should put the dark class on the html element if mode is dark", async () => {
    stubMatchMedia(false); // OS prefers light, but explicit dark must win.

    renderWithMode("dark");

    expect(await screen.findByTestId("effective-mode")).toHaveTextContent(
      "dark",
    );
    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    });
  });
});
