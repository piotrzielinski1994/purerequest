import type { Meta, StoryObj } from "@storybook/react-vite";
import { TokenHighlight } from "@/components/workspace/var-token";
import {
  effectiveFor,
  storyProcessEnv,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/TokenHighlight",
  component: TokenHighlight,
  tags: ["autodocs"],
  args: {
    text: "{{baseUrl}}/oauth/token",
    effective: effectiveFor("req-token"),
    processEnv: storyProcessEnv,
    environment: null,
  },
  decorators: [
    withWorkspace(),
    withFrame("w-[40rem] p-3 font-mono text-xs whitespace-pre"),
  ],
} satisfies Meta<typeof TokenHighlight>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ResolvedVariable: Story = {};

export const EnvironmentAndDotenv: Story = {
  args: {
    text: "{{baseUrl}}/data?key={{process.env.API_KEY}}",
    effective: effectiveFor("req-token", "dev"),
    environment: "dev",
  },
};

export const PathParam: Story = {
  args: {
    text: "{{baseUrl}}/users/:id",
    effective: effectiveFor("req-profile"),
    requestId: "req-profile",
    pathValues: { id: "1" },
  },
};

export const Unresolved: Story = {
  args: { text: "{{missingHost}}/users" },
};

export const NoResolutionContext: Story = {
  args: { text: "{{baseUrl}}/users/:id", effective: null },
};
