import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  profileRequest,
  sessionRequest,
} from "@/components/workspace/__tests__/fixtures";
import { PathParamsPanel } from "@/components/workspace/path-params-panel";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/PathParamsPanel",
  component: PathParamsPanel,
  tags: ["autodocs"],
  args: {
    request: profileRequest,
    highlight: storyHighlight(profileRequest.id),
  },
  decorators: [withWorkspace(), withFrame("w-[40rem]")],
} satisfies Meta<typeof PathParamsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const UrlParams: Story = {};

export const GridOnlyParam: Story = {
  args: {
    request: {
      ...sessionRequest,
      params: { path: [{ key: "tenant", value: "acme" }], query: [] },
    },
  },
};

export const NoParams: Story = {
  args: { request: sessionRequest },
};
