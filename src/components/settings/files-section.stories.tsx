import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilesSection } from "@/components/settings/files-section";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Settings/FilesSection",
  component: FilesSection,
  tags: ["autodocs"],
  decorators: [withFrame("w-[40rem] p-6")],
} satisfies Meta<typeof FilesSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Defaults: Story = {};

export const CustomPaths: Story = {
  parameters: {
    settings: {
      configPaths: {
        workspace: "D:/api/workspace",
        theme: "D:/dotfiles/purerequest/theme.json",
        keymap: "D:/dotfiles/purerequest/keymap.json",
      },
    },
  },
};
