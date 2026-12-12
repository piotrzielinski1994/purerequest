import type { Meta, StoryObj } from "@storybook/react-vite";
import { CodeGenDialog } from "@/components/workspace/code-gen-dialog";
import { RunOnMount, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/CodeGenDialog",
  component: CodeGenDialog,
  tags: ["autodocs"],
  render: () => (
    <>
      <CodeGenDialog />
      <RunOnMount run={(workspace) => workspace.openCodeGen()} />
    </>
  ),
} satisfies Meta<typeof CodeGenDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PostRequest: Story = {
  decorators: [withWorkspace()],
};

export const GetRequest: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: "req-profile" })],
};
