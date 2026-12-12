import type { Meta, StoryObj } from "@storybook/react-vite";
import { RequestPane } from "@/components/workspace/request-pane";
import { RunOnMount, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/RequestPane",
  component: RequestPane,
  tags: ["autodocs"],
  decorators: [withFrame("h-[28rem] w-[48rem] border")],
} satisfies Meta<typeof RequestPane>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [withWorkspace()],
};

export const AuthTab: Story = {
  decorators: [withWorkspace()],
  render: () => (
    <>
      <RequestPane />
      <RunOnMount run={(workspace) => workspace.setRequestTab("auth")} />
    </>
  ),
};

export const GraphqlBody: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: "req-graphql" })],
  render: () => (
    <>
      <RequestPane />
      <RunOnMount run={(workspace) => workspace.setRequestTab("body")} />
    </>
  ),
};

export const NoRequest: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: undefined })],
};
