import type { Meta, StoryObj } from "@storybook/react-vite";
import { UrlBar } from "@/components/workspace/url-bar";
import {
  pendingClient,
  RunOnMount,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/UrlBar",
  component: UrlBar,
  tags: ["autodocs"],
  decorators: [withFrame("w-[48rem] border-x border-t")],
} satisfies Meta<typeof UrlBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [withWorkspace()],
};

export const PathParams: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: "req-profile" })],
};

export const Sending: Story = {
  decorators: [withWorkspace({ httpClient: pendingClient() })],
  render: () => (
    <>
      <UrlBar />
      <RunOnMount run={(workspace) => workspace.sendRequest("req-token")} />
    </>
  ),
};

export const NoRequest: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: undefined })],
};
