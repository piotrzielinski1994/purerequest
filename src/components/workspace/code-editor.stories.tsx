import type { Meta, StoryObj } from "@storybook/react-vite";
import { CodeEditor } from "@/components/workspace/code-editor";
import {
  type EditorExtensionSets,
  useEditorExtensions,
} from "@/components/workspace/use-editor-extensions";
import { withFrame } from "@/test/stories";

type ExtensionSet =
  | "bodyExtensions"
  | "viewerExtensions"
  | "responseViewerExtensions"
  | "envExtensions";

function ThemedCodeEditor({
  set,
  ...props
}: Parameters<typeof CodeEditor>[0] & { set: ExtensionSet }) {
  const sets: EditorExtensionSets = useEditorExtensions();
  return <CodeEditor {...props} extensions={sets[set]} />;
}

const JSON_TEXT =
  '{\n  "id": 1,\n  "name": "Ada",\n  "roles": ["admin", "dev"]\n}';

const meta = {
  title: "Workspace/CodeEditor",
  component: CodeEditor,
  tags: ["autodocs"],
  args: { value: JSON_TEXT, extensions: [], editable: true, withFold: false },
  argTypes: { extensions: { control: false } },
  decorators: [withFrame("h-64 w-[40rem] border")],
} satisfies Meta<typeof CodeEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EditableJson: Story = {
  render: (args) => <ThemedCodeEditor {...args} set="bodyExtensions" />,
};

export const ReadOnlyViewer: Story = {
  args: { editable: true, withFold: true },
  render: (args) => (
    <ThemedCodeEditor {...args} set="responseViewerExtensions" />
  ),
};

export const PlainText: Story = {
  args: { value: "API_KEY=demo-key\nREGION=eu-central-1" },
  render: (args) => <ThemedCodeEditor {...args} set="envExtensions" />,
};
