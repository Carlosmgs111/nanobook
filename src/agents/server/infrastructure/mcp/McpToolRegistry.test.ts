import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Result } from "../../../../shared/domain/Result";
import type { AgentToolActor } from "../../../../shared/server/agents/AgentToolDefinition";
import type { AgentAuditWriter } from "../../application/ports/AgentAuditWriter";
import { McpToolRegistry } from "./McpToolRegistry";

const actor: AgentToolActor = {
  actorId: "owner",
  oauthClientId: "claude",
  scopes: ["nanobooks:read", "nanobooks:write"],
};

class CustomError extends Error {}

const INIT = {
  protocolVersion: "2025-03-26",
  capabilities: {},
  clientInfo: { name: "test", version: "1" },
};

function connect(registry: McpToolRegistry, who: AgentToolActor = actor) {
  const handler = createMcpHandler(
    () => {
      const server = new McpServer({ name: "test", version: "1" });
      registry.mount(server, who);
      return server;
    },
    { legacy: "stateless", responseMode: "json" },
  );
  let id = 0;
  async function rpc(method: string, params: Record<string, unknown> = {}) {
    const response = await handler.fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
      }),
    );
    const body = await response.text();
    const payload = body.trimStart().startsWith("{")
      ? body
      : body.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("");
    return JSON.parse(payload) as { result?: any; error?: unknown };
  }
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    await rpc("initialize", INIT);
    return (await rpc("tools/call", { name, arguments: args })).result;
  };
  return { rpc, call };
}

function setup() {
  const audit = { write: vi.fn().mockResolvedValue(undefined) } satisfies AgentAuditWriter;
  return { audit, registry: new McpToolRegistry(audit) };
}

const read = "nanobooks:read";
const write = "nanobooks:write";

describe("McpToolRegistry", () => {
  it("lists a defined tool with its description and schema", async () => {
    const { registry } = setup();
    registry.register({
      name: "echo",
      description: "Repite el texto",
      scope: read,
      input: z.object({ text: z.string() }),
      handler: async ({ input }) => Result.ok(input.text),
    });
    const { rpc } = connect(registry);
    await rpc("initialize", INIT);
    const { result } = await rpc("tools/list");

    expect(result.tools).toHaveLength(1);
    expect(result.tools[0]).toMatchObject({ name: "echo", description: "Repite el texto" });
    expect(result.tools[0].inputSchema.properties).toHaveProperty("text");
  });

  it("refuses a call without the required scope and never runs the handler", async () => {
    const { registry } = setup();
    const handler = vi.fn().mockResolvedValue(Result.ok("x"));
    registry.register({ name: "save", description: "d", scope: write, input: z.object({}), handler });
    const result = await connect(registry, { ...actor, scopes: [read] }).call("save");

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({ code: 403 });
    expect(handler).not.toHaveBeenCalled();
  });

  it("serializes the value as JSON, or as bare text with format text", async () => {
    const { registry } = setup();
    registry.register({
      name: "asJson", description: "d", scope: read, input: z.object({}),
      handler: async () => Result.ok("hola"),
    });
    registry.register({
      name: "asText", description: "d", scope: read, input: z.object({}), format: "text",
      handler: async () => Result.ok("hola"),
    });
    const { call } = connect(registry);

    expect((await call("asJson")).content[0].text).toBe('"hola"');
    expect((await call("asText")).content[0].text).toBe("hola");
  });

  it("audits a successful call with the target, and not a failed one", async () => {
    const { registry, audit } = setup();
    registry.register({
      name: "save", description: "d", scope: write,
      input: z.object({ nanobookId: z.string(), fail: z.boolean().optional() }),
      handler: async ({ input }) => (input.fail ? Result.fail(new Error("x")) : Result.ok({ id: "doc-9" })),
      audit: (input, value) => ({ nanobookId: input.nanobookId, documentId: value.id }),
    });
    const { call } = connect(registry);

    await call("save", { nanobookId: "book-1", fail: true });
    expect(audit.write).not.toHaveBeenCalled();

    await call("save", { nanobookId: "book-1" });
    expect(audit.write).toHaveBeenCalledOnce();
    expect(audit.write).toHaveBeenCalledWith({
      actorId: "owner", oauthClientId: "claude", toolName: "save",
      nanobookId: "book-1", documentId: "doc-9", requestId: expect.any(String),
    });
  });

  it("answers a failed call with a generic 500 and no internal detail", async () => {
    const { registry } = setup();
    registry.register({
      name: "boom", description: "d", scope: read, input: z.object({}),
      handler: async () => Result.fail(new CustomError("secreto")),
    });
    const failed = await connect(registry).call("boom");

    expect(failed.isError).toBe(true);
    expect(failed.content[0].text).toBe('{"code":500,"error":"La operación no pudo completarse"}');
  });

  it("gives each mounted server the actor of its own request", async () => {
    const { registry } = setup();
    registry.register({
      name: "who", description: "d", scope: read, input: z.object({}),
      handler: async ({ actor: current }) => Result.ok(current.actorId),
    });
    const [a, b] = await Promise.all([
      connect(registry, { ...actor, actorId: "ana" }).call("who"),
      connect(registry, { ...actor, actorId: "beto" }).call("who"),
    ]);

    expect(a.content[0].text).toBe('"ana"');
    expect(b.content[0].text).toBe('"beto"');
  });

  it("rejects a duplicated tool name", () => {
    const { registry } = setup();
    const tool = { name: "dup", description: "d", scope: read, input: z.object({}), handler: async () => Result.ok(1) };
    registry.register(tool);
    expect(() => registry.register(tool)).toThrow(/dup/);
  });
});
