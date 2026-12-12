import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { GraphqlBodyEditor } from "@/components/workspace/graphql-body-editor";
import { storyGraphqlRequest, withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/GraphqlBodyEditor",
  component: GraphqlBodyEditor,
  tags: ["autodocs"],
  args: {
    query: storyGraphqlRequest.body.types.graphql.query,
    variables: storyGraphqlRequest.body.types.graphql.variables,
    onQueryChange: fn(),
    onVariablesChange: fn(),
  },
  decorators: [withFrame("h-96 w-[40rem] border")],
} satisfies Meta<typeof GraphqlBodyEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const QueryWithVariables: Story = {};

export const Empty: Story = {
  args: { query: "", variables: "" },
};
