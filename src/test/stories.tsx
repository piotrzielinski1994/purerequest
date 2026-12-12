import type { Decorator } from "@storybook/react-vite";
import { type ComponentProps, useEffect, useRef } from "react";
import {
  profileRequest,
  sessionRequest,
  tokenRequest,
} from "@/components/workspace/__tests__/fixtures";
import type { TokenHighlightContext } from "@/components/workspace/editable-key-value-table";
import {
  useWorkspace,
  type WorkspaceContextValue,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { createFakeHttpClient } from "@/lib/http/fake-client";
import type { HttpClient, SendResult } from "@/lib/http/model";
import { DEMO_RESPONSE } from "@/lib/workspace/demo-seed";
import type { FolderNode, RequestNode, TreeNode } from "@/lib/workspace/model";
import { resolveConfig } from "@/lib/workspace/resolve";

export const storyTokenRequest: RequestNode = {
  ...tokenRequest,
  response: tokenRequest.response && {
    ...tokenRequest.response,
    timings: DEMO_RESPONSE.timings,
    dissection: DEMO_RESPONSE.dissection,
  },
};

export const storyGraphqlRequest: RequestNode = {
  ...profileRequest,
  id: "req-graphql",
  name: "users query",
  method: "POST",
  url: "{{baseUrl}}/graphql",
  params: { path: [], query: [] },
  body: {
    active: "graphql",
    types: {
      json: "",
      form: [],
      multipart: [],
      graphql: {
        query:
          "query Users($first: Int) {\n  users(first: $first) {\n    id\n    name\n  }\n}",
        variables: '{\n  "first": 10\n}',
      },
    },
  },
  response: undefined,
};

export const storyAuthFolder: FolderNode = {
  kind: "folder",
  id: "folder-auth",
  name: "Auth",
  config: {
    variables: [{ key: "baseUrl", value: "https://api.example.com" }],
    environments: [
      {
        name: "dev",
        variables: [{ key: "baseUrl", value: "https://dev.api.example.com" }],
      },
      {
        name: "prod",
        variables: [{ key: "baseUrl", value: "https://api.example.com" }],
      },
    ],
    headers: [{ key: "X-Client", value: "purerequest" }],
  },
  environmentColors: { dev: "#16a34a80", prod: "#dc262680" },
  dotenv: "CLIENT_SECRET=s3cr3t-value",
  children: [
    {
      kind: "folder",
      id: "folder-oauth",
      name: "OAuth",
      config: {},
      children: [storyTokenRequest],
    },
  ],
};

export const storyUsersFolder: FolderNode = {
  kind: "folder",
  id: "folder-users",
  name: "Users",
  config: {
    variables: [{ key: "baseUrl", value: "https://users.example.com" }],
  },
  children: [profileRequest, storyGraphqlRequest],
};

export const storyTree: TreeNode[] = [
  storyAuthFolder,
  storyUsersFolder,
  sessionRequest,
];

export const STORY_EXPANDED_IDS = [
  "folder-auth",
  "folder-oauth",
  "folder-users",
];

export const storyEnvText = "API_KEY=demo-key\nREGION=eu-central-1";

export const effectiveFor = (requestId: string, environment?: string) =>
  resolveConfig(storyTree, requestId, { environment });

export const storyProcessEnv = { API_KEY: "demo-key", REGION: "eu-central-1" };

export const storyHighlight = (
  requestId = storyTokenRequest.id,
): TokenHighlightContext => ({
  effective: effectiveFor(requestId),
  processEnv: storyProcessEnv,
  environment: null,
  ownScopeId: requestId,
  requestId,
});

export const okClient = (): HttpClient =>
  createFakeHttpClient({ ok: true, response: DEMO_RESPONSE });

export const errorClient = (error: string): HttpClient =>
  createFakeHttpClient({ ok: false, error } satisfies SendResult);

export const pendingClient = (): HttpClient => ({
  send: () => new Promise<SendResult>(() => {}),
  cancel: () => Promise.resolve(),
});

type WorkspaceProps = Omit<
  ComponentProps<typeof WorkspaceProvider>,
  "children"
>;

export const withWorkspace =
  (props: WorkspaceProps = {}): Decorator =>
  (Story) => (
    <WorkspaceProvider
      tree={storyTree}
      initialExpandedIds={STORY_EXPANDED_IDS}
      initialActiveRequestId={storyTokenRequest.id}
      envText={storyEnvText}
      httpClient={okClient()}
      onTreeChange={() => Promise.resolve({ ok: true })}
      {...props}
    >
      <Story />
    </WorkspaceProvider>
  );

export const withFrame =
  (className: string): Decorator =>
  (Story) => (
    <div className={className}>
      <Story />
    </div>
  );

export function RunOnMount({
  run,
}: {
  run: (workspace: WorkspaceContextValue) => void;
}) {
  const workspace = useWorkspace();
  const hasRun = useRef(false);
  useEffect(() => {
    if (hasRun.current) {
      return;
    }
    hasRun.current = true;
    run(workspace);
  });
  return null;
}
