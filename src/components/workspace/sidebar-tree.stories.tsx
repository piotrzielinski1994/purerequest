import type { Meta, StoryObj } from "@storybook/react-vite";
import { SidebarTree } from "@/components/workspace/sidebar-tree";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/SidebarTree",
  component: SidebarTree,
  tags: ["autodocs"],
  decorators: [withFrame("flex h-[28rem] w-72 flex-col border bg-muted/30")],
} satisfies Meta<typeof SidebarTree>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Expanded: Story = {
  decorators: [withWorkspace()],
};

export const Collapsed: Story = {
  decorators: [withWorkspace({ initialExpandedIds: [] })],
};

export const Loading: Story = {
  decorators: [withWorkspace({ tree: [], isLoading: true })],
};

export const Empty: Story = {
  decorators: [withWorkspace({ tree: [], initialActiveRequestId: undefined })],
};

export const NoWorkspace: Story = {
  decorators: [
    withWorkspace({
      tree: [],
      initialActiveRequestId: undefined,
      onTreeChange: undefined,
    }),
  ],
};
