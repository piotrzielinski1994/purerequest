import type { Meta, StoryObj } from "@storybook/react-vite";
import { EnvSection } from "@/components/settings/env-section";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Settings/EnvSection",
  component: EnvSection,
  tags: ["autodocs"],
  decorators: [withFrame("h-80 w-[40rem]")],
} satisfies Meta<typeof EnvSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {
  decorators: [withWorkspace()],
};

export const Empty: Story = {
  decorators: [withWorkspace({ envText: "" })],
};
