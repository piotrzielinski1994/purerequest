import type { Meta, StoryObj } from "@storybook/react-vite";
import { SettingsView } from "@/components/workspace/settings-view";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/SettingsView",
  component: SettingsView,
  tags: ["autodocs"],
  decorators: [withWorkspace(), withFrame("h-[36rem] w-[56rem] border")],
} satisfies Meta<typeof SettingsView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Theme: Story = {};

export const Env: Story = {
  parameters: { settings: { settingsSection: "env" } },
};

export const Shortcuts: Story = {
  parameters: { settings: { settingsSection: "shortcuts" } },
};

export const Files: Story = {
  parameters: { settings: { settingsSection: "files" } },
};

export const Updates: Story = {
  parameters: { settings: { settingsSection: "updates" } },
};
