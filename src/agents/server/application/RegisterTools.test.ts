import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Result } from "../../../shared/domain/Result";
import { AGENT_SCOPES } from "../../../shared/server/agents/AgentToolDefinition";
import { RegisterTools } from "./RegisterTools";

describe("RegisterTools", () => {
  it("hands each tool definition to the registrar", () => {
    const registrar = { define: vi.fn() };
    const tool = {
      name: "ping",
      description: "d",
      scope: AGENT_SCOPES.read,
      input: z.object({}),
      handler: async () => Result.ok("pong"),
    };

    new RegisterTools(registrar).register(tool);

    expect(registrar.define).toHaveBeenCalledWith(tool);
  });
});
