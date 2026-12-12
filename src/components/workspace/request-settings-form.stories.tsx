import type { Meta, StoryObj } from "@storybook/react-vite";
import { RequestSettingsForm } from "@/components/workspace/config-editor";
import {
  storyGraphqlRequest,
  storyTokenRequest,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/RequestSettingsForm",
  component: RequestSettingsForm,
  tags: ["autodocs"],
  args: { request: storyTokenRequest },
  decorators: [withWorkspace(), withFrame("h-[28rem] w-[40rem] border")],
} satisfies Meta<typeof RequestSettingsForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const JsonRequest: Story = {};

export const GraphqlRequest: Story = {
  args: { request: storyGraphqlRequest },
};
