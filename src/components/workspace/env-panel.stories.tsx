import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { EnvPanel } from "@/components/workspace/config-panels";
import {
  storyAuthFolder,
  storyHighlight,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/EnvPanel",
  component: EnvPanel,
  tags: ["autodocs"],
  args: {
    config: storyAuthFolder.config,
    dotenv: storyAuthFolder.dotenv ?? "",
    envNames: ["dev", "prod"],
    envColors: storyAuthFolder.environmentColors,
    onEnvColorChange: fn(),
    highlight: storyHighlight(),
    reveal: null,
    onConfigChange: fn(),
    onDotenvChange: fn(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof EnvPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Environments: Story = {};

export const InheritedEnvironment: Story = {
  args: {
    config: {},
    envNames: ["dev"],
    envColors: {},
    envOrigins: { dev: "Auth" },
  },
};

export const DotenvView: Story = {
  args: { reveal: { nonce: 1, view: "dotenv" } },
};

export const NoEnvironments: Story = {
  args: { config: {}, dotenv: "", envNames: [], envColors: {} },
};
