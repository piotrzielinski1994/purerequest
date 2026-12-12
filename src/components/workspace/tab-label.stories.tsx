import type { Meta, StoryObj } from "@storybook/react-vite";
import { TabLabel } from "@/components/workspace/tab-label";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/TabLabel",
  component: TabLabel,
  tags: ["autodocs"],
  args: { children: "token" },
  decorators: [
    withFrame("group inline-flex h-9 items-center border px-3 text-sm"),
  ],
} satisfies Meta<typeof TabLabel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Short: Story = {};

export const OverflowSlidesOnHover: Story = {
  args: { children: "a very long request name that overflows the tab" },
};

export const Widened: Story = {
  args: {
    children: "a very long request name that overflows the tab",
    className: "max-w-96",
  },
};
