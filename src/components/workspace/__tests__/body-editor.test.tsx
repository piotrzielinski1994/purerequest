import { diagnosticCount, forceLinting } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

// Imported even though it does not exist yet: the test must fail on the missing
// feature (module/component), not on a typo. Once body-editor.tsx ships, these
// assertions pin the editor's wiring.
import { BodyEditor } from "@/components/workspace/body-editor";

// forceLinting runs the source synchronously but dispatches diagnostics through
// Promise.resolve().then (a microtask), so the count is only updated after the
// queue drains. Awaiting a resolved promise lets that dispatch land.
function flushLint(): Promise<void> {
  return Promise.resolve();
}

function liveView(container: HTMLElement): EditorView {
  const editorEl = container.querySelector<HTMLElement>(".cm-editor");
  if (!editorEl) {
    throw new Error(".cm-editor not found");
  }
  const view = EditorView.findFromDOM(editorEl);
  if (!view) {
    throw new Error("live EditorView not found");
  }
  return view;
}

describe("BodyEditor", () => {
  // AC-004 — side-effect-contract: the JSON language extension is wired.
  it("should apply the JSON language to the editor", () => {
    const { container } = render(
      <BodyEditor value={'{ "a": 1 }'} onChange={() => {}} />,
    );

    expect(container.querySelector(".cm-content")).toHaveAttribute(
      "data-language",
      "json",
    );
  });

  // AC-003 — side-effect-contract: edits flow out through onChange.
  it("should report edits through onChange when the document changes", () => {
    let reported: string | null = null;
    const { container } = render(
      <BodyEditor value="" onChange={(next) => (reported = next)} />,
    );

    const view = liveView(container);
    view.dispatch({ changes: { from: 0, insert: '{"x":1}' } });

    expect(reported).toBe('{"x":1}');
  });

  // AC-008 — behavior: malformed JSON produces a lint diagnostic.
  it("should flag malformed JSON with a lint diagnostic", async () => {
    const { container } = render(
      <BodyEditor value={'{ "a": 1, }'} onChange={() => {}} />,
    );

    const view = liveView(container);
    forceLinting(view);
    await flushLint();

    expect(diagnosticCount(view.state)).toBeGreaterThan(0);
  });

  // AC-008 — behavior: well-formed JSON produces no diagnostics.
  it("should not flag well-formed JSON", async () => {
    const { container } = render(
      <BodyEditor value={'{ "a": 1 }'} onChange={() => {}} />,
    );

    const view = liveView(container);
    forceLinting(view);
    await flushLint();

    expect(diagnosticCount(view.state)).toBe(0);
  });

  // behavior: the editor shows NO line-number gutter.
  it("should not render a line-number gutter", () => {
    const { container } = render(
      <BodyEditor value={'{\n  "a": 1\n}'} onChange={() => {}} />,
    );

    expect(container.querySelector(".cm-lineNumbers")).toBeNull();
  });

  // behavior: the editor keeps the fold gutter (collapse/expand blocks).
  it("should render a fold gutter for collapsing blocks", () => {
    const { container } = render(
      <BodyEditor value={'{\n  "a": 1\n}'} onChange={() => {}} />,
    );

    expect(container.querySelector(".cm-foldGutter")).not.toBeNull();
  });
});
