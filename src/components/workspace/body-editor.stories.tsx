import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { BodyEditor } from "@/components/workspace/body-editor";
import { tokenCandidates } from "@/components/workspace/token-complete";
import {
  effectiveFor,
  storyProcessEnv,
  storyTokenRequest,
  withFrame,
} from "@/test/stories";

const meta = {
  title: "Workspace/BodyEditor",
  component: BodyEditor,
  tags: ["autodocs"],
  args: {
    value: '{\n  "grant_type": "client_credentials",\n  "scope": "read"\n}',
    onChange: fn(),
  },
  decorators: [withFrame("h-64 w-[40rem] border")],
} satisfies Meta<typeof BodyEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Json: Story = {};

export const Empty: Story = {
  args: { value: "" },
};

export const WithTokenCompletion: Story = {
  args: {
    value: '{\n  "client_id": "{{"\n}',
    candidates: tokenCandidates(
      effectiveFor(storyTokenRequest.id),
      storyProcessEnv,
      storyTokenRequest.id,
    ),
  },
};
