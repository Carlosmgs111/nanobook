import { describe, expect, it, vi } from "vitest";
import { AccessDeniedError, createAuthorizer } from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import type {
  AgentErrorMapper,
  AgentToolDefinition,
  AgentToolRegistry,
} from "../../../../shared/server/agents/AgentToolRegistry";
import { ReadableNanobooks } from "../../application/ReadableNanobooks";
import { Nanobook } from "../../domain/Nanobook";
import { NanobookNotFoundError } from "../../domain/errors";
import { registerNanobookAgentTools } from "./registerNanobookAgentTools";

type AnyTool = AgentToolDefinition<any, any>;

function setup(options: { allowed?: boolean } = {}) {
  const tools = new Map<string, AnyTool>();
  const mappers: AgentErrorMapper[] = [];
  const registry: AgentToolRegistry = {
    define: (tool) => void tools.set(tool.name, tool as AnyTool),
    mapErrors: (mapper) => void mappers.push(mapper),
    decorate: () => undefined,
  };
  const reading = {
    getNanobookById: vi.fn(async () => Result.ok("nanobook")),
    listNanobooks: vi.fn(async () => Result.ok([])),
  };
  const authorizer = createAuthorizer([
    {
      appliesTo: ["nanobook"],
      evaluate: async () =>
        options.allowed === false ? { effect: "deny", reason: "forbidden" } : { effect: "allow" },
    } as never,
  ]);
  const createNanobook = { execute: vi.fn() };
  const updateNanobook = vi.fn();
  registerNanobookAgentTools(registry, {
    readable: new ReadableNanobooks(reading as never, authorizer),
    createNanobook: createNanobook as never,
    updateNanobook,
  });
  return { tools, mappers, reading, createNanobook, updateNanobook };
}

const actor = { actorId: "actor", oauthClientId: "client", scopes: [] };

describe("registerNanobookAgentTools", () => {
  it("define las cuatro herramientas con su scope", () => {
    const { tools } = setup();
    expect([...tools.keys()]).toEqual([
      "list_nanobooks",
      "get_nanobook",
      "create_nanobook",
      "update_nanobook",
    ]);
    expect(tools.get("get_nanobook")?.scope).toBe("nanobooks:read");
    expect(tools.get("list_nanobooks")?.scope).toBe("nanobooks:read");
    expect(tools.get("create_nanobook")?.scope).toBe("nanobooks:write");
    expect(tools.get("update_nanobook")?.scope).toBe("nanobooks:write");
  });

  it("get_nanobook sin acceso no llega al repositorio", async () => {
    const { tools, reading } = setup({ allowed: false });
    const result = await tools.get("get_nanobook")!.handler({ actor, input: { nanobookId: "one" } });
    expect(result.isSuccess).toBe(false);
    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect(reading.getNanobookById).not.toHaveBeenCalled();
  });

  it("get_nanobook con acceso lee el nanobook", async () => {
    const { tools, reading } = setup();
    const result = await tools.get("get_nanobook")!.handler({ actor, input: { nanobookId: "one" } });
    expect(result.getValue()).toBe("nanobook");
    expect(reading.getNanobookById).toHaveBeenCalledWith("one");
  });

  it("create_nanobook crea para el actor y audita el id nuevo", async () => {
    const { tools, createNanobook } = setup();
    const book = Nanobook.create({ id: "new", ownerId: "actor", slug: "s", name: "N" }).getValue();
    createNanobook.execute.mockResolvedValue(Result.ok(book));
    const tool = tools.get("create_nanobook")!;
    const input = { name: "N", slug: "s" };
    await tool.handler({ actor, input });
    expect(createNanobook.execute).toHaveBeenCalledWith("actor", input);
    expect(tool.audit!(input, book)).toEqual({ nanobookId: "new" });
  });

  it("update_nanobook separa el id del resto y audita el nanobook", async () => {
    const { tools, updateNanobook } = setup();
    updateNanobook.mockResolvedValue(Result.ok("x"));
    const tool = tools.get("update_nanobook")!;
    const input = { nanobookId: "one", name: "Nuevo" };
    await tool.handler({ actor, input });
    expect(updateNanobook).toHaveBeenCalledWith("actor", "one", { name: "Nuevo" });
    expect(tool.audit!(input, undefined)).toEqual({ nanobookId: "one" });
  });

  it("mapea NanobookNotFoundError a 404 e ignora otros errores", () => {
    const { mappers } = setup();
    const error = new NanobookNotFoundError("x");
    expect(mappers[0](error)).toEqual({ code: 404, error: error.message });
    expect(mappers[0](new Error("otro"))).toBeUndefined();
  });
});
