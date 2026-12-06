import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FinancialContentServerModule } from "../../../../financial-content/server";
import { RenderingModule } from "../../../../rendering/server";
import { InMemoryEventBus } from "../../../../shared/infrastructure/InMemoryEventBus";
import { financialGuideExamples } from "../../../../financial-content/shared/guide/financialAuthoringGuide";
import { Result } from "../../../../shared/domain/Result";
import { registerDocumentAgentGuides } from "../../../../documents/server/infraestructure/agents/registerDocumentAgentGuides";
import { registerDocumentAgentTools } from "../../../../documents/server/infraestructure/agents/registerDocumentAgentTools";
import { registerNanobookAgentGuides } from "../../../../nanobooks/server/infraestructure/agents/registerNanobookAgentGuides";
import { registerNanobookAgentTools } from "../../../../nanobooks/server/infraestructure/agents/registerNanobookAgentTools";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { AgentToolError } from "../../../../shared/server/agents/AgentToolError";
import { AgentModule } from "../..";
import type { AgentActor } from "../../application/dto";
import { NANOBOOK_MCP_INSTRUCTIONS } from "./nanobookMcpInstructions";

// `requireMcpAuth` verifica el token contra Better Auth; aquí acepta la cabecera `x-claims` (JSON)
// como los claims ya validados.
vi.mock("@better-auth/mcp", () => ({
  requireMcpAuth:
    (_auth: unknown, handler: (request: Request, claims: unknown) => Promise<Response>) =>
    (request: Request) =>
      handler(request, JSON.parse(request.headers.get("x-claims") ?? "{}")),
}));

const actor: AgentActor = {
  actorId: "owner",
  oauthClientId: "claude",
  scopes: ["nanobooks:read", "nanobooks:write"],
};

function createdDocument() {
  const date = new Date("2026-01-01");
  return {
    parse: () => ({ documentId: "doc-1", revision: 1, metadata: { id: "doc-1", createdAt: date, updatedAt: date } }),
  };
}

/**
 * Compone `agents` con los registros reales de `nanobooks` y `documents` sobre casos de uso
 * falsos, como hace `Application`, y habla con él por JSON-RPC como un agente.
 */
function connect(scopes: readonly string[] = actor.scopes) {
  const createDocument = vi.fn().mockResolvedValue(Result.ok(createdDocument()));
  const updateDocument = vi.fn().mockResolvedValue(Result.ok(createdDocument()));
  const audit = { write: vi.fn().mockResolvedValue(undefined) };
  const agents = AgentModule.create({ auth: {} as never, mcpResource: "http://localhost/mcp" }, audit);
  const pageCache = { get: async () => null, set: async () => {}, invalidate: async () => Result.ok(undefined) };
  const rendering = RenderingModule.create(new InMemoryEventBus(), agents.registerTools, agents.registerGuides, pageCache as never);
  FinancialContentServerModule.create(rendering.blocks, agents.registerGuides);
  registerDocumentAgentGuides(agents.registerGuides);
  registerNanobookAgentGuides(agents.registerGuides);
  registerNanobookAgentTools(agents.registerTools, {
    readable: {
      list: vi.fn().mockResolvedValue(Result.ok([])),
      get: vi.fn().mockResolvedValue(Result.ok({})),
    } as never,
    createNanobook: { execute: vi.fn().mockResolvedValue(Result.ok({ getId: () => "book-1" })) },
    updateNanobook: vi.fn().mockResolvedValue(Result.ok({})) as never,
  });
  registerDocumentAgentTools(agents.registerTools, {
    listDocuments: { execute: vi.fn().mockResolvedValue(Result.ok([])) },
    readDocument: { execute: vi.fn().mockResolvedValue(Result.ok({})) },
    createDocument: { execute: createDocument },
    updateDocument: { execute: updateDocument },
  });
  agents.registerGuides.register({
    topic: "external-guide",
    summary: "Guía de un módulo externo ficticio.",
    content: "# Guía externa",
  });
  agents.registerTools.register({
    name: "external_missing",
    description: "Herramienta que falla con un error deliberado.",
    scope: AGENT_SCOPES.read,
    input: z.object({}),
    handler: async () => Result.fail(new AgentToolError(404, "Recurso no encontrado")),
  });
  const externalHandler = vi.fn().mockResolvedValue(Result.ok({ pong: true }));
  // Un módulo ficticio que no existe en el código: basta con recibir el registro.
  agents.registerTools.register({
    name: "external_ping",
    description: "Herramienta de un módulo externo ficticio.",
    scope: AGENT_SCOPES.read,
    input: z.object({ word: z.string() }),
    handler: externalHandler,
  });

  const claims = { sub: actor.actorId, client_id: actor.oauthClientId, scope: scopes.join(" ") };

  let id = 0;
  async function rpc(method: string, params: Record<string, unknown> = {}) {
    const response = await agents.mcpEndpoint(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "x-claims": JSON.stringify(claims),
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
      }),
    );
    const body = await response.text();
    // Según los encabezados, el manejador responde con JSON o con un evento SSE.
    const payload = body.trimStart().startsWith("{")
      ? body
      : body.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("");
    return JSON.parse(payload) as { result?: any; error?: unknown };
  }
  const init = () =>
    rpc("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
  return { rpc, init, createDocument, updateDocument, audit, externalHandler };
}

const documentArgs = (content: string, path = "nota") => ({
  nanobookId: "book-1",
  path,
  title: "Nota",
  description: "Una nota",
  content,
});

describe("nanobook MCP server, as an agent sees it", () => {
  it("points the agent to the guides and the financial blocks in the server instructions", async () => {
    const { init } = connect();
    const { result } = await init();

    expect(result.instructions).toBe(NANOBOOK_MCP_INSTRUCTIONS);
    expect(result.instructions).toContain("get_guide");
    expect(result.instructions).toContain("financial-blocks");
    expect(result.instructions).toContain("validate_markdown_blocks");
    expect(result.instructions).toMatch(/Nunca inventes/);
  });

  it("describes every tool and registers the two block tools", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/list");

    const names = result.tools.map((tool: { name: string }) => tool.name);
    expect(names.filter((name: string) => !name.startsWith("external_")).sort()).toEqual(
      [
        "list_nanobooks", "get_nanobook", "create_nanobook", "update_nanobook", "list_documents",
        "get_document", "create_document", "update_document", "get_guide",
        "validate_markdown_blocks",
      ].sort(),
    );
    for (const tool of result.tools) {
      expect(tool.description, `${tool.name} sin descripción`).toBeTruthy();
    }
  });

  it("serves a guide per financial block, each with its template", async () => {
    const { rpc, init } = connect();
    await init();

    for (const name of Object.keys(financialGuideExamples)) {
      const { result } = await rpc("tools/call", { name: "get_guide", arguments: { topic: name } });
      expect(result.content[0].text).toContain("```" + name + "\n");
    }
    const rules = await rpc("tools/call", { name: "get_guide", arguments: { topic: "financial-blocks" } });
    expect(rules.result.content[0].text.startsWith("# Guía")).toBe(true);
  });

  it("validates a bad block and returns where and why", async () => {
    const { rpc, init } = connect();
    await init();
    const bad = ["# Nota", "", "```financial-chartt", "chart: line", "```"].join("\n");
    const { result } = await rpc("tools/call", {
      name: "validate_markdown_blocks",
      arguments: { content: bad },
    });

    const report = JSON.parse(result.content[0].text);
    expect(report.valid).toBe(false);
    expect(report.issues[0]).toMatchObject({ block: "financial-chartt", line: 3 });
  });

  it("reports a document with only valid blocks as valid", async () => {
    const { rpc, init } = connect();
    await init();
    const good = ["```price-chart", financialGuideExamples["price-chart"], "```"].join("\n");
    const { result } = await rpc("tools/call", {
      name: "validate_markdown_blocks",
      arguments: { content: good },
    });

    expect(JSON.parse(result.content[0].text)).toEqual({ valid: true, issues: [] });
  });

  it("keeps the instructions short: the index rule up front and a pointer to the guides", async () => {
    const { init } = connect();
    const { result } = await init();
    const text: string = result.instructions;

    expect(text).toContain("get_guide");
    expect(text).toContain("El documento índice (`index`) es la portada de su sección");
    expect(text).toContain("index-list");
    expect(text.length).toBeLessThan(1500);
  });

  it("explains the index rule in full in the documents guide", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/call", { name: "get_guide", arguments: { topic: "documents" } });
    const text: string = result.content[0].text;

    expect(text).toContain("El documento índice: portada de su sección");
    expect(text).toContain("Nunca quites ese bloque");
    expect(text).toContain("root-<nanobookId>");
    expect(text).toContain("siempre además al menos un documento propio");
    expect(text).toContain("create_document");
  });

  it("lists every module guide in the index", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/call", { name: "get_guide", arguments: {} });
    const text: string = result.content[0].text;

    for (const topic of ["documents", "nanobooks", "markdown-blocks", "financial-blocks", "price-chart", "external-guide"]) {
      expect(text).toContain("- " + topic + ":");
    }
  });

  it("repeats the index rule in the descriptions an agent reads when it decides", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/list");
    const description = (name: string): string =>
      result.tools.find((tool: { name: string }) => tool.name === name).description;

    expect(description("create_nanobook")).toContain("index-list");
    expect(description("create_nanobook")).toContain("create_document");
    expect(description("create_document")).toContain("/index");
    expect(description("update_document")).toContain("conserva el bloque `index-list`");
  });

  it("does not let an actor without the read scope fetch the guide", async () => {
    const { rpc, init } = connect([]);
    await init();
    const { result } = await rpc("tools/call", { name: "get_guide", arguments: { topic: "financial-blocks" } });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({ code: 403 });
  });

  it("does not let a token without the write scope create documents", async () => {
    const { rpc, init, createDocument, audit } = connect(["nanobooks:read"]);
    await init();
    const { result } = await rpc("tools/call", { name: "create_document", arguments: documentArgs("# Nota") });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({ code: 403 });
    expect(createDocument).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it("audits a saved document with the actor and the ids it touched", async () => {
    const { rpc, init, audit } = connect();
    await init();
    await rpc("tools/call", { name: "create_document", arguments: documentArgs("# Nota") });

    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "owner",
        oauthClientId: "claude",
        toolName: "create_document",
        nanobookId: "book-1",
        documentId: "doc-1",
      }),
    );
  });

  it("serves and invokes a tool that an external module registered on the same registry", async () => {
    const { rpc, init, externalHandler } = connect();
    await init();
    const list = await rpc("tools/list");
    expect(list.result.tools.map((tool: { name: string }) => tool.name)).toContain("external_ping");

    const { result } = await rpc("tools/call", { name: "external_ping", arguments: { word: "hola" } });

    expect(externalHandler).toHaveBeenCalledWith({ actor, input: { word: "hola" } });
    expect(JSON.parse(result.content[0].text)).toEqual({ pong: true });
  });

  it("serves a guide registered by a module and lists the topics when none is given", async () => {
    const { rpc, init } = connect();
    await init();

    const guide = await rpc("tools/call", { name: "get_guide", arguments: { topic: "external-guide" } });
    expect(guide.result.content[0].text).toBe("# Guía externa");

    const index = await rpc("tools/call", { name: "get_guide", arguments: {} });
    expect(index.result.content[0].text).toContain("- external-guide: Guía de un módulo externo ficticio.");

    const unknown = await rpc("tools/call", { name: "get_guide", arguments: { topic: "nope" } });
    expect(unknown.result.content[0].text).toContain('No existe la guía "nope"');
  });

  it("does not let a token without the read scope read guides", async () => {
    const { rpc, init } = connect([]);
    await init();
    const { result } = await rpc("tools/call", { name: "get_guide", arguments: {} });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({ code: 403 });
  });

  it("delivers the error a tool chose, and hides an unexpected one behind a generic 500", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/call", { name: "external_missing", arguments: {} });

    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toEqual({ code: 404, error: "Recurso no encontrado" });
  });
});
