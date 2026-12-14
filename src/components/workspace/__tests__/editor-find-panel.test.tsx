import { openSearchPanel } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useEditorExtensions } from "@/components/workspace/use-editor-extensions";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";

describe("body editor find panel (R1)", () => {
  // AC-018, AC-020, TC-027 - behavior: opening find in the body editor shows the shared pureui find
  // panel, never CodeMirror's default search panel
  it("should open the pureui find panel and no default search panel if find opens in the body editor", async () => {
    let body: Extension | undefined;
    function Probe() {
      body = useEditorExtensions().bodyExtensions;
      return <span data-testid="probe" />;
    }
    render(
      <SettingsProvider store={createInMemorySettingsStore(DEFAULT_SETTINGS)}>
        <ThemeProvider>
          <Probe />
        </ThemeProvider>
      </SettingsProvider>,
    );
    await screen.findByTestId("probe");
    await waitFor(() => expect(body).toBeDefined());

    const parent = document.createElement("div");
    document.body.appendChild(parent);
    const view = new EditorView({
      state: EditorState.create({
        doc: "hello",
        extensions: body as Extension,
      }),
      parent,
    });
    openSearchPanel(view);

    await waitFor(() => {
      expect(parent.querySelector(".cm-pureui-find")).not.toBeNull();
    });
    expect(parent.querySelector(".cm-search")).toBeNull();
    view.destroy();
    parent.remove();
  });
});
