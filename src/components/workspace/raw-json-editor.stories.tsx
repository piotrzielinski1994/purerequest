import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { RawJsonEditor } from "@/components/workspace/config-editor";
import { withFrame, withWorkspace } from "@/test/stories";

const parseObject = (text: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const meta = {
  title: "Workspace/RawJsonEditor",
  component: RawJsonEditor,
  tags: ["autodocs"],
  args: {
    id: "raw-json-story",
    saved:
      '{\n  "timeoutMs": 5000,\n  "headers": [{ "key": "Accept", "value": "application/json" }]\n}',
    parse: parseObject,
    onSave: fn(),
    commit: (_parsed, tree) => tree,
  },
  argTypes: {
    parse: { control: false },
    commit: { control: false },
    schema: { control: false },
  },
  decorators: [withWorkspace(), withFrame("h-80 w-[40rem] border")],
} satisfies Meta<typeof RawJsonEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ValidObject: Story = {};

export const InvalidJson: Story = {
  args: { saved: '{\n  "timeoutMs": 5000,\n  "headers": [\n}' },
};
