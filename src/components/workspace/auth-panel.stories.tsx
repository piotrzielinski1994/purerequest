import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AuthPanel } from "@/components/workspace/config-panels";
import { authOf } from "@/lib/workspace/model";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/AuthPanel",
  component: AuthPanel,
  tags: ["autodocs"],
  args: {
    config: {
      auth: authOf({ active: "bearer", token: "{{process.env.API_KEY}}" }),
    },
    onChange: fn(),
    highlight: storyHighlight(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof AuthPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Bearer: Story = {};

export const Basic: Story = {
  args: {
    config: {
      auth: authOf({ active: "basic", username: "admin", password: "s3cret" }),
    },
  },
};

export const Inherit: Story = {
  args: { config: { auth: authOf({ active: "inherit" }) } },
};

export const NoAuth: Story = {
  args: { config: { auth: authOf({ active: "none" }) } },
};
