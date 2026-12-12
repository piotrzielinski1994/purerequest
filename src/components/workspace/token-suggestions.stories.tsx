import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { TokenSuggestionList } from "@/components/workspace/token-suggestions";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/TokenSuggestionList",
  component: TokenSuggestionList,
  tags: ["autodocs"],
  args: {
    id: "token-suggestions-story",
    candidates: [
      { name: "userId", kind: "variable", source: "" },
      { name: "baseUrl", kind: "environment", source: "Auth" },
      { name: "tokenUrl", kind: "variable", source: "Auth" },
      { name: "process.env.API_KEY", kind: "dotenv", source: ".env" },
      { name: "process.env.REGION", kind: "dotenv", source: ".env" },
    ],
    activeIndex: 0,
    onPick: fn(),
    onActivate: fn(),
  },
  decorators: [withFrame("relative h-72 w-80")],
} satisfies Meta<typeof TokenSuggestionList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FirstActive: Story = {};

export const DotenvActive: Story = {
  args: { activeIndex: 3 },
};

export const SingleCandidate: Story = {
  args: {
    candidates: [{ name: "baseUrl", kind: "environment", source: "Auth" }],
  },
};
