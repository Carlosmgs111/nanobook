import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Result } from "../../domain/Result";
import { AgentToolError, type AgentToolRegistration, withToolErrors } from "./AgentToolError";
import { AGENT_SCOPES, type AgentToolDefinition } from "./AgentToolDefinition";

class KnownError extends Error {}

function setup() {
  const registered: AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>[] = [];
  const base = { register: (tool) => void registered.push(tool as never) } as AgentToolRegistration;
  const tools = withToolErrors(base, (error) => (error instanceof KnownError ? new AgentToolError(404, "No existe") : undefined));
  return { tools, registered };
}

const call = { actor: { actorId: "a", oauthClientId: "c", scopes: [] }, input: {} };
const tool = (handler: AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>["handler"]) => ({
  name: "t",
  description: "d",
  scope: AGENT_SCOPES.read,
  input: z.object({}),
  handler,
});

describe("withToolErrors", () => {
  it("replaces a recognized failure with its AgentToolError", async () => {
    const { tools, registered } = setup();
    tools.register(tool(async () => Result.fail(new KnownError())));

    const error = (await registered[0].handler(call)).getError();

    expect(error).toBeInstanceOf(AgentToolError);
    expect(error).toMatchObject({ code: 404, message: "No existe" });
  });

  it("leaves an unrecognized failure as it was", async () => {
    const { tools, registered } = setup();
    const unexpected = new Error("boom");
    tools.register(tool(async () => Result.fail(unexpected)));

    expect((await registered[0].handler(call)).getError()).toBe(unexpected);
  });

  it("does not touch a success and keeps the rest of the definition", async () => {
    const { tools, registered } = setup();
    const audit = () => ({ nanobookId: "n" });
    tools.register({ ...tool(async () => Result.ok({ id: 1 })), audit });

    expect((await registered[0].handler(call)).getValue()).toEqual({ id: 1 });
    expect(registered[0].audit).toBe(audit);
  });
});
