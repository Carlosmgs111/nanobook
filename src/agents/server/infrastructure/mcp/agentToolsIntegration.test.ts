import { createMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FinancialContentModule } from "../../../../financial-content/browser";
import { createBlockRegistry } from "../../../../rendering/shared";
import { financialGuideExamples } from "../../../../financial-content/shared/guide/financialAuthoringGuide";
import { Result } from "../../../../shared/domain/Result";
import { registerDocumentAgentTools } from "../../../../documents/server/infraestructure/agents/registerDocumentAgentTools";
import { registerNanobookAgentTools } from "../../../../nanobooks/server/infraestructure/agents/registerNanobookAgentTools";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolRegistry";
import { AgentModule } from "../..";
import type { AgentActor } from "../../application/dto";
import { NANOBOOK_MCP_INSTRUCTIONS } from "./nanobookMcpInstructions";

const actor: AgentActor = {
  actorId: "owner",
  oauthClientId: "claude",
  scopes: ["nanobooks:read", "nanobooks:write"],
};

function createdDocument() {
  return { getDocumentId: () => ({ getValue: () => "doc-1" }), revision: 1 };
}

/**
 * Compone `agents` con los registros reales de `nanobooks` y `documents` sobre casos de uso
 * falsos, como hace `Application`, y habla con él por JSON-RPC como un agente.
 */
function connect(scopes: readonly string[] = actor.scopes) {
  const createDocument = vi.fn().mockResolvedValue(Result.ok(createdDocument()));
  const updateDocument = vi.fn().mockResolvedValue(Result.ok(createdDocument()));
  const audit = { write: vi.fn().mockResolvedValue(undefined) };
  const agents = AgentModule.create(
    FinancialContentModule.create(createBlockRegistry()).markdownBlockAdvisor,
    audit,
  );
  registerNanobookAgentTools(agents.registry, {
    readable: {
      list: vi.fn().mockResolvedValue(Result.ok([])),
      get: vi.fn().mockResolvedValue(Result.ok({})),
    } as never,
    createNanobook: { execute: vi.fn().mockResolvedValue(Result.ok({ getId: () => "book-1" })) },
    updateNanobook: vi.fn().mockResolvedValue(Result.ok({})) as never,
  });
  registerDocumentAgentTools(agents.registry, {
    listDocuments: { execute: vi.fn().mockResolvedValue(Result.ok([])) },
    readDocument: { execute: vi.fn().mockResolvedValue(Result.ok({})) },
    createDocument: { execute: createDocument },
    updateDocument: { execute: updateDocument },
  });
  const externalHandler = vi.fn().mockResolvedValue(Result.ok({ pong: true }));
  // Un módulo ficticio que no existe en el código: basta con recibir el registro.
  agents.registry.define({
    name: "external_ping",
    description: "Herramienta de un módulo externo ficticio.",
    scope: AGENT_SCOPES.read,
    input: z.object({ word: z.string() }),
    handler: externalHandler,
  });

  const handler = createMcpHandler(
    () => agents.createMcpServer({ ...actor, scopes }),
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
  it("announces the financial blocks in the server instructions", async () => {
    const { init } = connect();
    const { result } = await init();

    expect(result.instructions).toBe(NANOBOOK_MCP_INSTRUCTIONS);
    expect(result.instructions).toContain("get_markdown_blocks_guide");
    expect(result.instructions).toContain("validate_markdown_blocks");
    expect(result.instructions).toMatch(/Nunca inventes/);
  });

  it("describes every tool and registers the two block tools", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/list");

    const names = result.tools.map((tool: { name: string }) => tool.name);
    expect(names.filter((name: string) => name !== "external_ping").sort()).toEqual(
      [
        "list_nanobooks", "get_nanobook", "create_nanobook", "update_nanobook", "list_documents",
        "get_document", "create_document", "update_document", "get_markdown_blocks_guide",
        "validate_markdown_blocks",
      ].sort(),
    );
    for (const tool of result.tools) {
      expect(tool.description, `${tool.name} sin descripción`).toBeTruthy();
    }
  });

  it("serves the guide as plain Markdown text that contains a template for every block", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/call", { name: "get_markdown_blocks_guide", arguments: {} });

    const text: string = result.content[0].text;
    expect(text.startsWith("# Guía")).toBe(true);
    for (const name of Object.keys(financialGuideExamples)) expect(text).toContain(`\`\`\`${name}\n`);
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

  it("saves a document with an invalid block but warns the agent in a second message", async () => {
    const { rpc, init, createDocument } = connect();
    await init();
    const bad = ["```price-chart", ": : [", "```"].join("\n");
    const { result } = await rpc("tools/call", { name: "create_document", arguments: documentArgs(bad) });

    expect(createDocument).toHaveBeenCalledOnce();
    expect(result.isError).toBeUndefined();
    expect(result.content).toHaveLength(2);
    expect(result.content[1].text).toContain("el documento se guardó");
    expect(result.content[1].text).toContain("línea 1 · price-chart");
    expect(result.content[1].text).toContain("update_document");
  });

  it("adds no warning when every block is valid", async () => {
    const { rpc, init } = connect();
    await init();
    const good = ["Texto", "", "```price-chart", financialGuideExamples["price-chart"], "```"].join("\n");
    const { result } = await rpc("tools/call", { name: "create_document", arguments: documentArgs(good) });

    expect(result.content).toHaveLength(1);
  });

  it("tells the agent up front that the index document shows no content", async () => {
    const { init } = connect();
    const { result } = await init();
    const text: string = result.instructions;

    expect(text).toContain("El documento índice no muestra contenido");
    expect(text).toContain("root-<nanobookId>");
    expect(text).toContain("siempre además al menos un documento propio");
    expect(text).toContain("create_document");
  });

  it("repeats the index rule in the descriptions an agent reads when it decides", async () => {
    const { rpc, init } = connect();
    await init();
    const { result } = await rpc("tools/list");
    const description = (name: string): string =>
      result.tools.find((tool: { name: string }) => tool.name === name).description;

    expect(description("create_nanobook")).toMatch(/NO muestra contenido/);
    expect(description("create_nanobook")).toContain("create_document");
    expect(description("create_document")).toContain("/index");
    expect(description("update_document")).toMatch(/solo el título y la descripción/);
  });

  it("warns when information is written to the index, since its page never shows it", async () => {
    const { rpc, init, createDocument } = connect();
    await init();
    const { result } = await rpc("tools/call", {
      name: "create_document",
      arguments: documentArgs("# Portada\n\nInformación importante.", "index"),
    });

    expect(createDocument).toHaveBeenCalledOnce();
    expect(result.content).toHaveLength(2);
    expect(result.content[1].text).toContain("documento índice");
    expect(result.content[1].text).toContain("create_document");
  });

  it("combines the index warning and the block warnings in a single note", async () => {
    const { rpc, init, updateDocument } = connect();
    await init();
    const content = ["# Portada", "", "```price-chart", ": : [", "```"].join("\n");
    const { result } = await rpc("tools/call", {
      name: "update_document",
      arguments: { ...documentArgs(content, "seccion/index"), id: "doc-1" },
    });

    expect(updateDocument).toHaveBeenCalledOnce();
    expect(result.isError).toBeUndefined();
    expect(result.content).toHaveLength(2);
    expect(result.content[1].text).toContain("price-chart");
    expect(result.content[1].text).toContain("documento índice");
    // Primero los bloques (los decora `agents`) y después el índice (lo decora `documents`).
    expect(result.content[1].text.indexOf("price-chart")).toBeLessThan(
      result.content[1].text.indexOf("documento índice"),
    );
  });

  it("adds no index warning for the title the system writes or for an ordinary document", async () => {
    const { rpc, init } = connect();
    await init();

    const system = await rpc("tools/call", {
      name: "update_document",
      arguments: { ...documentArgs("# Mi nanobook\n", "index"), id: "root-1" },
    });
    const ordinary = await rpc("tools/call", {
      name: "create_document",
      arguments: documentArgs("# Resumen\n\nTexto", "resumen"),
    });

    for (const response of [system, ordinary]) {
      expect(response.result.isError).toBeUndefined();
      expect(response.result.content).toHaveLength(1);
    }
  });

  it("does not let an actor without the read scope fetch the guide", async () => {
    const { rpc, init } = connect([]);
    await init();
    const { result } = await rpc("tools/call", { name: "get_markdown_blocks_guide", arguments: {} });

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
});
