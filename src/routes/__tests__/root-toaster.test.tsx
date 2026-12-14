import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { rootRoute } from "@/routes/__root";
import { indexRoute } from "@/routes/index";

// The persisted settings say mode "dark"; the jsdom OS preference (setup.ts matchMedia) is light.
vi.mock("@/lib/settings/tauri-store", async () => {
  const { createInMemorySettingsStore: create } = await import(
    "@/lib/settings/in-memory-store"
  );
  const { DEFAULT_SETTINGS: defaults } = await import(
    "@/lib/settings/settings"
  );
  return {
    createTauriSettingsStore: () =>
      create({ ...defaults, theme: { ...defaults.theme, mode: "dark" } }),
  };
});

function renderApp() {
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

describe("root toaster (F1)", () => {
  // AC-012, AC-003, TC-023 - behavior: one toaster, themed by the app mode (dark) not the OS (light)
  it("should mount exactly one toaster that renders dark toasts if the app mode is dark and the OS prefers light", async () => {
    renderApp();
    await screen.findByText(/no workspace/i);

    act(() => {
      toast("Hello", { duration: Number.POSITIVE_INFINITY });
    });

    await screen.findByText("Hello");
    expect(
      document.querySelectorAll('section[aria-label^="Notifications"]'),
    ).toHaveLength(1);
    expect(
      document
        .querySelector("[data-sonner-toaster]")
        ?.getAttribute("data-sonner-theme"),
    ).toBe("dark");
  });
});
