import type { Meta, StoryObj } from "@storybook/react-vite";
import { EnvSelector } from "@/components/workspace/env-selector";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/EnvSelector",
  component: EnvSelector,
  tags: ["autodocs"],
  decorators: [withFrame("flex h-9 w-72 items-stretch justify-end border-b")],
} satisfies Meta<typeof EnvSelector>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NoEnvironment: Story = {
  decorators: [withWorkspace()],
};

export const ActiveEnvironment: Story = {
  decorators: [withWorkspace({ activeEnvironment: "dev" })],
};

export const NoEnvironmentsDefined: Story = {
  decorators: [withWorkspace({ initialActiveRequestId: "req-session" })],
};
