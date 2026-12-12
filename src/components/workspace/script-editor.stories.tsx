import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ScriptEditor } from "@/components/workspace/script-editor";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/ScriptEditor",
  component: ScriptEditor,
  tags: ["autodocs"],
  args: {
    value:
      'bru.setVar("startedAt", Date.now());\nreq.setHeader("X-Trace", "story");',
    stage: "pre",
    onChange: fn(),
    ariaLabel: "Pre-request",
  },
  argTypes: { stage: { control: "select", options: ["pre", "post"] } },
  decorators: [withFrame("h-64 w-[40rem] border")],
} satisfies Meta<typeof ScriptEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PreRequest: Story = {};

export const PostResponse: Story = {
  args: {
    stage: "post",
    ariaLabel: "Post-response",
    value:
      'const body = res.getBody();\nbru.setVar("token", body.access_token);',
  },
};

export const LintErrors: Story = {
  args: { value: "const x = ;\nundefinedThing();" },
};

export const Empty: Story = {
  args: { value: "" },
};
