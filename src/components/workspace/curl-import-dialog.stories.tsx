import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import { CurlImportDialog } from "@/components/workspace/curl-import-dialog";
import { RunOnMount, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/CurlImportDialog",
  component: CurlImportDialog,
  tags: ["autodocs"],
  decorators: [withWorkspace()],
  render: () => (
    <>
      <CurlImportDialog />
      <RunOnMount run={(workspace) => workspace.openCurlImport()} />
    </>
  ),
} satisfies Meta<typeof CurlImportDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Open: Story = {};

export const InvalidCommand: Story = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.type(
      await screen.findByLabelText("curl command"),
      "curl -X POST -H 'Accept: application/json'",
    );
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
  },
};
