import type { Meta, StoryObj } from "@storybook/react-vite";
import { Sidebar } from "@/components/workspace/sidebar";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/Sidebar",
  component: Sidebar,
  tags: ["autodocs"],
  decorators: [withFrame("h-[32rem] w-72 border")],
} satisfies Meta<typeof Sidebar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [withWorkspace({ activeEnvironment: "dev" })],
};

export const EmptyWorkspace: Story = {
  decorators: [withWorkspace({ tree: [], initialActiveRequestId: undefined })],
};
