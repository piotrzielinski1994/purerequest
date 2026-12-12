import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShortcutSettings } from "@/components/workspace/settings-view";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/ShortcutSettings",
  component: ShortcutSettings,
  tags: ["autodocs"],
  decorators: [withFrame("max-w-3xl p-6")],
} satisfies Meta<typeof ShortcutSettings>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Defaults: Story = {};

export const WithOverrides: Story = {
  parameters: {
    settings: {
      shortcuts: {
        "open-settings": ["Mod+Comma"],
        "toggle-console": ["Mod+J", "Mod+Shift+J"],
        "toggle-sidebar": [],
      },
    },
  },
};
