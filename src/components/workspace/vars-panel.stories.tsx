import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { VarsPanel } from "@/components/workspace/config-panels";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/VarsPanel",
  component: VarsPanel,
  tags: ["autodocs"],
  args: {
    config: {
      variables: [
        { key: "userId", value: "42" },
        { key: "tokenUrl", value: "{{baseUrl}}/oauth/token" },
      ],
    },
    onChange: fn(),
    highlight: storyHighlight(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof VarsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Populated: Story = {};

export const Empty: Story = {
  args: { config: {} },
};
