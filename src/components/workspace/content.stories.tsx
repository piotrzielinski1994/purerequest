import type { Meta, StoryObj } from "@storybook/react-vite";
import { Content } from "@/components/workspace/content";
import { RunOnMount, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/Content",
  component: Content,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  decorators: [withFrame("h-screen w-full")],
} satisfies Meta<typeof Content>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RequestOpen: Story = {
  decorators: [withWorkspace()],
};

export const NoRequest: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: undefined })],
};

export const SettingsTab: Story = {
  decorators: [withWorkspace()],
  render: () => (
    <>
      <Content />
      <RunOnMount run={(workspace) => workspace.openSettings()} />
    </>
  ),
};

export const SplitPanes: Story = {
  decorators: [withWorkspace()],
  render: () => (
    <>
      <Content />
      <RunOnMount run={(workspace) => workspace.splitPane("horizontal")} />
    </>
  ),
};
