import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { HighlightedInput } from "@/components/workspace/highlighted-input";
import { storyHighlight, withFrame, withWorkspace } from "@/test/stories";

function StatefulHighlightedInput(
  props: Parameters<typeof HighlightedInput>[0],
) {
  const [value, setValue] = useState(props.value);
  return (
    <HighlightedInput
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next);
        props.onChange(next);
      }}
    />
  );
}

const INPUT_CLASS =
  "h-9 w-full bg-background font-mono text-xs outline-none placeholder:text-muted-foreground";

const meta = {
  title: "Workspace/HighlightedInput",
  component: HighlightedInput,
  tags: ["autodocs"],
  args: {
    value: "https://api.example.com/users",
    onChange: fn(),
    ariaLabel: "Value",
    placeholder: "value",
    className: INPUT_CLASS,
  },
  render: (args) => <StatefulHighlightedInput {...args} />,
  decorators: [withWorkspace(), withFrame("relative h-9 w-[32rem] border")],
} satisfies Meta<typeof HighlightedInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PlainText: Story = {};

export const ResolvedTokens: Story = {
  args: {
    value: "{{baseUrl}}/users/:id?key={{process.env.API_KEY}}",
    highlight: { ...storyHighlight(), pathValues: { id: "42" } },
  },
};

export const UnresolvedToken: Story = {
  args: {
    value: "{{missingHost}}/users",
    highlight: storyHighlight(),
  },
};

export const Secret: Story = {
  args: { value: "s3cret-password", secret: true },
};

export const EmptyWithPlaceholder: Story = {
  args: { value: "", highlight: storyHighlight() },
};
