import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AccentField } from "@/components/workspace/accent-field";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/AccentField",
  component: AccentField,
  tags: ["autodocs"],
  args: { value: null, onChange: fn(), disabled: false },
  decorators: [withFrame("flex h-10.25 items-stretch border-b bg-muted/30")],
} satisfies Meta<typeof AccentField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NoAccent: Story = {};

export const PresetColor: Story = {
  args: { value: "#16a34a80" },
};

export const CustomHex: Story = {
  args: { value: "#9333eacc" },
};

export const Disabled: Story = {
  args: { value: "#2563eb80", disabled: true },
};
