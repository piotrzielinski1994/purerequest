import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProtocolDissection } from "@/components/workspace/protocol-dissection";
import { DEMO_RESPONSE } from "@/lib/workspace/demo-seed";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/ProtocolDissection",
  component: ProtocolDissection,
  tags: ["autodocs"],
  args: { response: DEMO_RESPONSE },
  decorators: [withFrame("flex h-[32rem] w-[48rem] flex-col border")],
} satisfies Meta<typeof ProtocolDissection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Decoded: Story = {};

export const NoDissection: Story = {
  args: { response: { ...DEMO_RESPONSE, dissection: undefined } },
};
