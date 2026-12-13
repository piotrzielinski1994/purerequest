import { describe, expect, it } from "vitest";
import type { RequestBody } from "@/lib/workspace/model";
import { emptyBody } from "@/lib/workspace/model";

// The graphql slot the model gains: emptyBody() seeds it blank, and it survives
// mode switches side-by-side with the other slots.
type GraphqlSlot = { query: string; variables: string };

const graphqlSlotOf = (body: RequestBody): GraphqlSlot =>
  (body.types as unknown as { graphql: GraphqlSlot }).graphql;

describe("emptyBody - graphql slot", () => {
  // AC-001 - behavior: emptyBody() seeds a blank graphql slot { query, variables }.
  it("should seed a blank graphql slot with empty query and variables", () => {
    expect(graphqlSlotOf(emptyBody())).toEqual({ query: "", variables: "" });
  });
});
