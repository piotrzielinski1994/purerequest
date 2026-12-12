import type { Meta, StoryObj } from "@storybook/react-vite";
import { sessionRequest } from "@/components/workspace/__tests__/fixtures";
import { TreeRow } from "@/components/workspace/tree-row";
import {
  storyAuthFolder,
  storyUsersFolder,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/TreeRow",
  component: TreeRow,
  tags: ["autodocs"],
  args: { node: sessionRequest, depth: 0 },
  decorators: [
    (Story) => (
      <ul role="tree" aria-label="Collection">
        <Story />
      </ul>
    ),
    withWorkspace(),
    withFrame("w-72 border bg-muted/30"),
  ],
} satisfies Meta<typeof TreeRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RequestRow: Story = {};

export const ExpandedFolder: Story = {
  args: { node: storyAuthFolder },
};

export const CollapsedFolder: Story = {
  args: { node: storyUsersFolder },
  decorators: [withWorkspace({ initialExpandedIds: [] })],
};

export const NestedDepth: Story = {
  args: { node: sessionRequest, depth: 2 },
};
