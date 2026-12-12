import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderPane } from "@/components/workspace/folder-pane";
import { RunOnMount, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/FolderPane",
  component: FolderPane,
  tags: ["autodocs"],
  decorators: [withWorkspace(), withFrame("h-[28rem] w-[56rem] border")],
} satisfies Meta<typeof FolderPane>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FolderWithEnvironments: Story = {
  render: () => (
    <>
      <FolderPane />
      <RunOnMount
        run={(workspace) => workspace.openConfigEditor("folder-auth")}
      />
    </>
  ),
};

export const FolderWithVariables: Story = {
  render: () => (
    <>
      <FolderPane />
      <RunOnMount
        run={(workspace) => workspace.openConfigEditor("folder-users")}
      />
    </>
  ),
};

export const EmptyFolder: Story = {
  render: () => (
    <>
      <FolderPane />
      <RunOnMount
        run={(workspace) => workspace.openConfigEditor("folder-oauth")}
      />
    </>
  ),
};
