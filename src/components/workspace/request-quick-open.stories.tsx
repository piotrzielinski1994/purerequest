import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { RequestQuickOpen } from "@/components/workspace/request-quick-open";
import { buildQuickOpenEntries } from "@/lib/workspace/quick-open";
import { storyTree } from "@/test/stories";

const meta = {
  title: "Workspace/RequestQuickOpen",
  component: RequestQuickOpen,
  tags: ["autodocs"],
  args: {
    open: true,
    onOpenChange: fn(),
    entries: buildQuickOpenEntries(storyTree),
    onSelect: fn(),
  },
} satisfies Meta<typeof RequestQuickOpen>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Open: Story = {};

export const NoRequests: Story = {
  args: { entries: [] },
};
