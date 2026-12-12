import type { Meta, StoryObj } from "@storybook/react-vite";
import { ContentHeader } from "@/components/workspace/content-header";
import { RunOnMount, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/ContentHeader",
  component: ContentHeader,
  tags: ["autodocs"],
  decorators: [withFrame("w-[48rem]")],
} satisfies Meta<typeof ContentHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SeveralTabs: Story = {
  decorators: [
    withWorkspace({
      initialOpenRequestIds: ["req-token", "req-profile", "req-session"],
    }),
  ],
};

export const DirtyTab: Story = {
  decorators: [
    withWorkspace({ initialOpenRequestIds: ["req-token", "req-profile"] }),
  ],
  render: () => (
    <>
      <ContentHeader />
      <RunOnMount
        run={(workspace) =>
          workspace.setRequestUrl("req-token", "https://api.example.com/edited")
        }
      />
    </>
  ),
};

export const FolderEditorTab: Story = {
  decorators: [withWorkspace()],
  render: () => (
    <>
      <ContentHeader />
      <RunOnMount
        run={(workspace) => workspace.openConfigEditor("folder-auth")}
      />
    </>
  ),
};

export const NoTabs: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: undefined })],
};
