import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ParamsPanel } from "@/components/workspace/config-panels";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/ParamsPanel",
  component: ParamsPanel,
  tags: ["autodocs"],
  args: {
    rows: [
      { key: "expand", value: "roles" },
      { key: "region", value: "{{process.env.REGION}}" },
      { key: "debug", value: "true", enabled: false },
    ],
    onChange: fn(),
    highlight: storyHighlight(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof ParamsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {};

export const Empty: Story = {
  args: { rows: [] },
};
