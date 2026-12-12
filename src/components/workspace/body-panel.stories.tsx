import type { Meta, StoryObj } from "@storybook/react-vite";
import { BodyPanel } from "@/components/workspace/body-panel";
import { useWorkspace } from "@/components/workspace/workspace-context";
import type { RequestBody, RequestNode } from "@/lib/workspace/model";
import {
  storyGraphqlRequest,
  storyTokenRequest,
  withFrame,
  withWorkspace,
} from "@/test/stories";

const body = (
  active: RequestBody["active"],
  types: Partial<RequestBody["types"]> = {},
): RequestBody => ({
  active,
  types: {
    json: "",
    form: [],
    multipart: [],
    graphql: { query: "", variables: "" },
    ...types,
  },
});

const withBody = (id: string, requestBody: RequestBody): RequestNode => ({
  ...storyTokenRequest,
  id,
  body: requestBody,
});

const jsonRequest = withBody(
  "req-body-json",
  body("json", { json: '{\n  "name": "Ada",\n  "role": "admin"\n}' }),
);
const noneRequest = withBody("req-body-none", body("none"));
const formRequest = withBody(
  "req-body-form",
  body("form", {
    form: [
      { key: "grant_type", value: "client_credentials" },
      { key: "client_secret", value: "{{process.env.API_KEY}}" },
      { key: "audience", value: "legacy", enabled: false },
    ],
  }),
);

function LiveBodyPanel({ request }: { request: RequestNode }) {
  const { activeRequest } = useWorkspace();
  return (
    <BodyPanel
      request={activeRequest?.id === request.id ? activeRequest : request}
    />
  );
}

const meta = {
  title: "Workspace/BodyPanel",
  component: BodyPanel,
  tags: ["autodocs"],
  args: { request: jsonRequest },
  render: (args) => <LiveBodyPanel request={args.request} />,
  decorators: [withFrame("h-96 w-[48rem] border")],
} satisfies Meta<typeof BodyPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

const scenario = (request: RequestNode): Story => ({
  args: { request },
  decorators: [
    withWorkspace({ tree: [request], initialActiveRequestId: request.id }),
  ],
});

export const Json: Story = scenario(jsonRequest);

export const NoBody: Story = scenario(noneRequest);

export const FormUrlEncoded: Story = scenario(formRequest);

export const GraphQL: Story = scenario(storyGraphqlRequest);
