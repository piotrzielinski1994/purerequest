import type { Meta, StoryObj } from "@storybook/react-vite";
import { KeyValueTable } from "@/components/workspace/key-value-table";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/KeyValueTable",
  component: KeyValueTable,
  tags: ["autodocs"],
  args: {
    rows: [
      { key: "Content-Type", value: "application/json" },
      { key: "Cache-Control", value: "no-cache" },
      { key: "X-Request-Id", value: "7f3c2a" },
    ],
    emptyLabel: "No headers",
  },
  decorators: [withFrame("w-[32rem] border")],
} satisfies Meta<typeof KeyValueTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {};

export const Empty: Story = {
  args: { rows: [] },
};
