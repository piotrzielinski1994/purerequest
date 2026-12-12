import type { Meta, StoryObj } from "@storybook/react-vite";
import { TimingWaterfall } from "@/components/workspace/timing-waterfall";
import { DEMO_RESPONSE } from "@/lib/workspace/demo-seed";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/TimingWaterfall",
  component: TimingWaterfall,
  tags: ["autodocs"],
  args: { response: DEMO_RESPONSE },
  decorators: [withFrame("flex h-64 w-[40rem] flex-col border")],
} satisfies Meta<typeof TimingWaterfall>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithTimings: Story = {};

export const SlowServer: Story = {
  args: {
    response: {
      ...DEMO_RESPONSE,
      timeMs: 2450,
      timings: { dnsMs: 4, connectMs: 40, waitingMs: 2300, downloadMs: 106 },
    },
  },
};

export const NoTimings: Story = {
  args: { response: { ...DEMO_RESPONSE, timings: undefined } },
};
