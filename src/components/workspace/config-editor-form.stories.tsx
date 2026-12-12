import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConfigEditorForm } from "@/components/workspace/config-editor";
import { storyAuthFolder, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/ConfigEditorForm",
  component: ConfigEditorForm,
  tags: ["autodocs"],
  args: {
    id: storyAuthFolder.id,
    config: storyAuthFolder.config,
    environmentColors: storyAuthFolder.environmentColors,
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[40rem] border")],
} satisfies Meta<typeof ConfigEditorForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FolderWithEnvironments: Story = {};

export const EmptyConfig: Story = {
  args: { id: "folder-oauth", config: {}, environmentColors: {} },
};
