import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { HeadersPanel } from "@/components/workspace/config-panels";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/HeadersPanel",
  component: HeadersPanel,
  tags: ["autodocs"],
  args: {
    config: {
      headers: [
        { key: "Accept", value: "application/json" },
        { key: "X-Api-Key", value: "{{process.env.API_KEY}}" },
        { key: "X-Debug", value: "1", enabled: false },
      ],
    },
    onChange: fn(),
    highlight: storyHighlight(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof HeadersPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {};

export const Empty: Story = {
  args: { config: {} },
};
