import type { Meta, StoryObj } from "@storybook/react-vite";
import { JsonViewer } from "@/components/workspace/json-viewer";
import { withFrame } from "@/test/stories";

const meta = {
  title: "Workspace/JsonViewer",
  component: JsonViewer,
  tags: ["autodocs"],
  args: {
    text: '{"id":1,"name":"Ada","roles":["admin","dev"],"profile":{"active":true,"score":9.5}}',
  },
  decorators: [withFrame("h-72 w-[40rem] border")],
} satisfies Meta<typeof JsonViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PrettifiedObject: Story = {};

export const PlainText: Story = {
  args: { text: "<html><body>Service unavailable</body></html>" },
};

export const Empty: Story = {
  args: { text: "" },
};
