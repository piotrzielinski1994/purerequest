import type { Meta, StoryObj } from "@storybook/react-vite";
import { ResponsePane } from "@/components/workspace/response-pane";
import {
  errorClient,
  pendingClient,
  RunOnMount,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/ResponsePane",
  component: ResponsePane,
  tags: ["autodocs"],
  decorators: [withFrame("flex h-[28rem] w-[48rem] flex-col border")],
} satisfies Meta<typeof ResponsePane>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Success: Story = {
  decorators: [withWorkspace()],
};

export const TimingTab: Story = {
  decorators: [withWorkspace()],
  render: () => (
    <>
      <ResponsePane />
      <RunOnMount run={(workspace) => workspace.setResponseTab("timing")} />
    </>
  ),
};

export const Sending: Story = {
  decorators: [withWorkspace({ httpClient: pendingClient() })],
  render: () => (
    <>
      <ResponsePane />
      <RunOnMount run={(workspace) => workspace.sendRequest("req-token")} />
    </>
  ),
};

export const RequestError: Story = {
  decorators: [
    withWorkspace({
      httpClient: errorClient("error sending request: connection refused"),
    }),
  ],
  render: () => (
    <>
      <ResponsePane />
      <RunOnMount run={(workspace) => workspace.sendRequest("req-token")} />
    </>
  ),
};

export const NoResponse: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: "req-graphql" })],
};
