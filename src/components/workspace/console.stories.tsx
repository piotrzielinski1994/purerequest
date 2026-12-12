import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import { Console } from "@/components/workspace/console";
import { withFrame, withWorkspace } from "@/test/stories";

const LOG_LINES = [
  "[2026-12-12][10:00:00][purerequest_lib][INFO] [app] started version=0.1.2",
  "[2026-12-12][10:00:01][webview][INFO] [workspace] loaded requests=4",
  "[2026-12-12][10:00:05][webview][WARN] [http] slow response ms=2400",
  '[2026-12-12][10:00:07][webview][ERROR] [import] failed reason="bad file"',
];

const meta = {
  title: "Workspace/Console",
  component: Console,
  tags: ["autodocs"],
  decorators: [withFrame("h-72 w-[48rem] border")],
} satisfies Meta<typeof Console>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  decorators: [withWorkspace()],
};

export const ScriptOutput: Story = {
  decorators: [
    withWorkspace({
      consoleLines: [
        "[pre] Hello World",
        '[post] {"id":7,"roles":["admin","dev"]}',
        "[post] warn: deprecated field 'scope'",
        "[pre] error: ReferenceError: 'tok' is not defined",
      ],
    }),
  ],
};

export const ApplicationLogs: Story = {
  decorators: [withWorkspace({ initialLogLines: LOG_LINES })],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: /^Logs/ }));
  },
};
