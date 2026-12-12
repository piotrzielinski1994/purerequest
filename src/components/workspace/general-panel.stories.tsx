import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { GeneralPanel } from "@/components/workspace/config-panels";
import { withFrame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/GeneralPanel",
  component: GeneralPanel,
  tags: ["autodocs"],
  args: {
    config: {},
    effectiveTimeout: {
      value: 30000,
      from: { scopeId: "default", scopeName: "default" },
    },
    onChange: fn(),
    httpVersion: "auto",
    onHttpVersionChange: fn(),
  },
  decorators: [withWorkspace(), withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof GeneralPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RequestDefaults: Story = {};

export const OwnTimeoutAndHttp3: Story = {
  args: {
    config: { timeoutMs: 5000 },
    effectiveTimeout: {
      value: 5000,
      from: { scopeId: "req-token", scopeName: "token" },
    },
    httpVersion: "h3",
  },
};

export const FolderInheritedTimeout: Story = {
  args: {
    effectiveTimeout: {
      value: 10000,
      from: { scopeId: "folder-auth", scopeName: "Auth" },
    },
    httpVersion: undefined,
    onHttpVersionChange: undefined,
  },
};
