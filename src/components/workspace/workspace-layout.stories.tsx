import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/WorkspaceLayout",
  component: WorkspaceLayout,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  decorators: [withFrame("h-screen w-full")],
} satisfies Meta<typeof WorkspaceLayout>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    withWorkspace({ initialOpenRequestIds: ["req-token", "req-profile"] }),
  ],
};

export const EnvironmentAccent: Story = {
  decorators: [withWorkspace({ activeEnvironment: "prod" })],
};

export const SidebarHidden: Story = {
  parameters: { settings: { sidebarHidden: true } },
  decorators: [withWorkspace()],
};
