import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { FindBar } from "@/components/workspace/find-bar";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/FindBar",
  component: FindBar,
  tags: ["autodocs"],
  args: {
    query: "token",
    activeIndex: 2,
    total: 5,
    onQueryChange: fn(),
    onNext: fn(),
    onPrev: fn(),
    onClose: fn(),
    onSubmit: fn(),
    autoFocus: false,
  },
  decorators: [withFrame("w-[32rem]")],
} satisfies Meta<typeof FindBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithMatches: Story = {};

export const NoMatches: Story = {
  args: { query: "missing", activeIndex: 0, total: 0 },
};

export const EmptyQuery: Story = {
  args: { query: "", activeIndex: 0, total: 0 },
};
