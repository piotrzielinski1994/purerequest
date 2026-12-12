import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeSection } from "@/components/settings/theme-section";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Settings/ThemeSection",
  component: ThemeSection,
  tags: ["autodocs"],
  decorators: [withWorkspace(), withFrame("h-[36rem] w-[48rem]")],
} satisfies Meta<typeof ThemeSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Light: Story = {
  parameters: { settings: { theme: { mode: "light" } } },
};

export const Dark: Story = {
  parameters: { settings: { theme: { mode: "dark" } } },
};

export const System: Story = {
  parameters: { settings: { theme: { mode: "system" } } },
};
