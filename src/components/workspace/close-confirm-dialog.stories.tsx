import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef } from "react";
import { CloseConfirmDialog } from "@/components/workspace/close-confirm-dialog";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { withWorkspace } from "@/test/stories";

function EditThenClose({
  ids,
  closeAll,
}: {
  ids: string[];
  closeAll: boolean;
}) {
  const {
    setRequestUrl,
    dirtyRequestIds,
    requestCloseRequest,
    requestCloseAll,
  } = useWorkspace();
  const hasAsked = useRef(false);

  useEffect(() => {
    for (const id of ids) {
      setRequestUrl(id, "https://api.example.com/edited");
    }
  }, []);

  useEffect(() => {
    if (hasAsked.current || !ids.every((id) => dirtyRequestIds.has(id))) {
      return;
    }
    hasAsked.current = true;
    if (closeAll) {
      requestCloseAll();
      return;
    }
    requestCloseRequest(ids[0]);
  }, [dirtyRequestIds]);

  return <CloseConfirmDialog />;
}

const meta = {
  title: "Workspace/CloseConfirmDialog",
  component: CloseConfirmDialog,
  tags: ["autodocs"],
  decorators: [
    withWorkspace({ initialOpenRequestIds: ["req-token", "req-profile"] }),
  ],
} satisfies Meta<typeof CloseConfirmDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const OneDirtyRequest: Story = {
  render: () => <EditThenClose ids={["req-token"]} closeAll={false} />,
};

export const CloseAllDirty: Story = {
  render: () => (
    <EditThenClose ids={["req-token", "req-profile"]} closeAll={true} />
  ),
};
