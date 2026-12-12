import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ScriptPanel } from "@/components/workspace/config-panels";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/ScriptPanel",
  component: ScriptPanel,
  tags: ["autodocs"],
  args: {
    config: {
      scripts: {
        pre: 'bru.setVar("startedAt", Date.now());',
        post: 'const body = res.getBody();\nbru.setVar("token", body.access_token);',
      },
    },
    onChange: fn(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof ScriptPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithScripts: Story = {};

export const Empty: Story = {
  args: { config: {} },
};
