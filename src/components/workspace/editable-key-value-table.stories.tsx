import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { EditableKeyValueTable } from "@/components/workspace/editable-key-value-table";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/EditableKeyValueTable",
  component: EditableKeyValueTable,
  tags: ["autodocs"],
  args: {
    rows: [
      { key: "Accept", value: "application/json" },
      { key: "X-Request-Id", value: "7f3c" },
    ],
    onChange: fn(),
  },
  decorators: [withWorkspace(), withFrame("w-[40rem]")],
} satisfies Meta<typeof EditableKeyValueTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {};

export const Empty: Story = {
  args: { rows: [] },
};

export const WithEnableToggle: Story = {
  args: {
    withToggle: true,
    rows: [
      { key: "grant_type", value: "client_credentials" },
      { key: "audience", value: "legacy", enabled: false },
    ],
  },
};

export const TokenHighlighting: Story = {
  args: {
    rows: [
      { key: "url", value: "{{baseUrl}}/users" },
      { key: "key", value: "{{process.env.API_KEY}}" },
      { key: "missing", value: "{{notDefined}}" },
    ],
    highlight: storyHighlight(),
  },
};
