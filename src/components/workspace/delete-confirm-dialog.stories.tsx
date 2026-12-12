import type { Meta, StoryObj } from "@storybook/react-vite";
import { DeleteConfirmDialog } from "@/components/workspace/delete-confirm-dialog";
import { RunOnMount, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/DeleteConfirmDialog",
  component: DeleteConfirmDialog,
  tags: ["autodocs"],
  decorators: [withWorkspace()],
} satisfies Meta<typeof DeleteConfirmDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NestedFolder: Story = {
  render: () => (
    <>
      <DeleteConfirmDialog />
      <RunOnMount
        run={(workspace) => workspace.requestDeleteNode("folder-auth")}
      />
    </>
  ),
};

export const FolderWithRequests: Story = {
  render: () => (
    <>
      <DeleteConfirmDialog />
      <RunOnMount
        run={(workspace) => workspace.requestDeleteNode("folder-users")}
      />
    </>
  ),
};
