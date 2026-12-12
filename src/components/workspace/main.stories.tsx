import type { Meta, StoryObj } from "@storybook/react-vite";
import { Main } from "@/components/workspace/main";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/Main",
  component: Main,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  decorators: [withFrame("h-screen w-full")],
} satisfies Meta<typeof Main>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    withWorkspace({
      initialOpenRequestIds: ["req-token", "req-profile"],
      consoleLines: ["[pre] Hello World", '[post] {"id":7}'],
    }),
  ],
};

export const ConsoleHidden: Story = {
  parameters: { settings: { consoleHidden: true } },
  decorators: [withWorkspace()],
};

export const EmptyWorkspace: Story = {
  decorators: [withWorkspace({ tree: [], initialActiveRequestId: undefined })],
};
