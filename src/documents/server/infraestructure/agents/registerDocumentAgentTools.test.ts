import { describe, expect, it, vi } from "vitest";
import { createAuthorizer } from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import type { RegisterTools } from "../../../../agents/server";
import type { AgentToolDefinition } from "../../../../shared/server/agents/AgentToolDefinition";
import { ListDocumentsForActor } from "../../application/agents/ListDocumentsForActor";
import { ReadDocumentForActor } from "../../application/agents/ReadDocumentForActor";
import { CreateDocument } from "../../application/CreateDocument";
import { UpdateDocument } from "../../application/UpdateDocument";
import { Document } from "../../domain/Document";
import { DocumentNotFoundError } from "../../domain/errors";
import { registerDocumentAgentTools, type DocumentAgentToolDeps } from "./registerDocumentAgentTools";

type AnyTool = AgentToolDefinition<any, any>;

function fakeRegistry() {
  const tools = new Map<string, AnyTool>();
  const registry: RegisterTools = {
    register: (tool) => void tools.set(tool.name, tool as AnyTool),
  };
  return { tools, registry };
}

/** Casos de uso reales con política falsa `evaluate` y repositorio/lecturas dobles. */
function setup(options: { allowed?: boolean } = {}) {
  const { tools, registry } = fakeRegistry();
  const authorizer = createAuthorizer([
    {
      appliesTo: ["nanobook", "document"],
      evaluate: async () =>
        options.allowed === false ? { effect: "deny", reason: "forbidden" } : { effect: "allow" },
    } as never,
  ]);
  // Las lecturas dobles responden como lo harían con esa política: denegadas o vacías.
  const denied = { kind: "denied" as const, reason: "forbidden" as const };
  const listReadable = { execute: vi.fn(async () => (options.allowed === false ? denied : { kind: "listed" as const, documents: [] })) };
  const read = { execute: vi.fn(async () => (options.allowed === false ? denied : { kind: "not-found" as const })) };
  const repository = { getByPath: vi.fn(async () => Result.ok(undefined)), getById: vi.fn() };
  const eventBus = { publish: vi.fn(), subscribe: vi.fn() };
  registerDocumentAgentTools(registry, {
    listDocuments: new ListDocumentsForActor(listReadable as never),
    readDocument: new ReadDocumentForActor(read as never),
    createDocument: new CreateDocument(repository as never, eventBus as never, authorizer),
    updateDocument: new UpdateDocument(repository as never, eventBus as never, authorizer),
  });
  return { tools, listReadable, read, repository };
}

/** Casos de uso dobles para comprobar los argumentos y la auditoría. */
function setupWithDoubles() {
  const { tools, registry } = fakeRegistry();
  const deps = {
    listDocuments: { execute: vi.fn() },
    readDocument: { execute: vi.fn() },
    createDocument: { execute: vi.fn() },
    updateDocument: { execute: vi.fn() },
  };
  registerDocumentAgentTools(registry, deps as unknown as DocumentAgentToolDeps);
  return { tools, deps };
}

const actor = { actorId: "actor", oauthClientId: "client", scopes: [] };

describe("registerDocumentAgentTools", () => {
  it("define las cuatro herramientas con su scope", () => {
    const { tools } = setup();
    expect([...tools.keys()]).toEqual(["list_documents", "get_document", "create_document", "update_document"]);
    expect(tools.get("list_documents")?.scope).toBe("nanobooks:read");
    expect(tools.get("get_document")?.scope).toBe("nanobooks:read");
    expect(tools.get("create_document")?.scope).toBe("nanobooks:write");
    expect(tools.get("update_document")?.scope).toBe("nanobooks:write");
  });

  it("list_documents y get_document sin acceso fallan con la decisión de las lecturas", async () => {
    const { tools, listReadable, read } = setup({ allowed: false });
    const listed = await tools.get("list_documents")!.handler({ actor, input: { nanobookId: "book" } });
    const got = await tools.get("get_document")!.handler({ actor, input: { nanobookId: "book", path: "a" } });
    expect(listed.getError()).toMatchObject({ code: 403, message: "No tienes permiso sobre este recurso" });
    expect(got.getError()).toMatchObject({ code: 403, message: "No tienes permiso sobre este recurso" });
  });

  it("get_document de un path inexistente falla con un 404 para el agente", async () => {
    const { tools } = setup();
    const result = await tools.get("get_document")!.handler({ actor, input: { nanobookId: "book", path: "a" } });
    expect(result.getError()).toMatchObject({ code: 404, message: new DocumentNotFoundError("a").message });
  });

  it("create_document rechaza sin permiso de escritura (lo autoriza el caso de uso)", async () => {
    const { tools, repository } = setup({ allowed: false });
    const result = await tools.get("create_document")!.handler({
      actor,
      input: { nanobookId: "book", path: "a", title: "A", description: "", content: "x" },
    });
    expect(result.getError()).toMatchObject({ code: 403, message: "No tienes permiso sobre este recurso" });
    expect(repository.getByPath).not.toHaveBeenCalled();
  });

  it("update_document rechaza sin permiso de escritura (lo autoriza el caso de uso)", async () => {
    const { tools, repository } = setup({ allowed: false });
    const result = await tools.get("update_document")!.handler({
      actor,
      input: { nanobookId: "book", id: "a", path: "a", title: "A", description: "", content: "x" },
    });
    expect(result.getError()).toMatchObject({ code: 403, message: "No tienes permiso sobre este recurso" });
    expect(repository.getByPath).not.toHaveBeenCalled();
  });

  it("accepts a layout when creating and updating", () => {
    const { tools } = setup();
    const base = { nanobookId: "b", path: "p", title: "t", description: "", content: "", layout: { "left-side": ["navigation"] } };

    expect(tools.get("create_document")!.input.safeParse(base).success).toBe(true);
    expect(tools.get("update_document")!.input.safeParse({ ...base, id: "doc-1" }).success).toBe(true);
    expect(tools.get("create_document")!.input.safeParse({ ...base, layout: "navigation" }).success).toBe(false);
  });

  it("create_document usa al actor como autor por defecto y audita el documento nuevo", async () => {
    const { tools, deps } = setupWithDoubles();
    const date = new Date("2026-01-01");
    const document = Document.create(
      "guia",
      { id: "guia", title: "G", description: "", createdAt: date, updatedAt: date },
      "x",
    ).getValue();
    deps.createDocument.execute.mockResolvedValue(Result.ok(document));
    const tool = tools.get("create_document")!;
    const input = { nanobookId: "book", path: "guia", title: "G", description: "", content: "x" };
    const created = await tool.handler({ actor, input });
    expect(created.getValue()).toMatchObject({
      documentId: "guia",
      revision: 1,
      metadata: { id: "guia", createdAt: date.toISOString() },
    });
    expect(deps.createDocument.execute).toHaveBeenCalledWith(
      "book",
      { path: "guia", title: "G", description: "", content: "x", author: "actor" },
      "actor",
    );
    await tool.handler({ actor, input: { ...input, author: "otro" } });
    expect(deps.createDocument.execute).toHaveBeenLastCalledWith(
      "book",
      expect.objectContaining({ author: "otro" }),
      "actor",
    );
    expect(tool.audit!(input, created.getValue())).toEqual({ nanobookId: "book", documentId: "guia" });
  });

  it("update_document separa el nanobook y audita el id del documento", async () => {
    const { tools, deps } = setupWithDoubles();
    const date = new Date("2026-01-01");
    const document = Document.create(
      "a",
      { id: "d1", title: "A", description: "", createdAt: date, updatedAt: date },
      "x",
    ).getValue();
    deps.updateDocument.execute.mockResolvedValue(Result.ok(document));
    const tool = tools.get("update_document")!;
    const input = { nanobookId: "book", id: "d1", path: "a", title: "A", description: "", content: "x" };
    const updated = await tool.handler({ actor, input });
    expect(updated.getValue()).toMatchObject({ metadata: { id: "d1", updatedAt: date.toISOString() } });
    expect(deps.updateDocument.execute).toHaveBeenCalledWith(
      "book",
      { id: "d1", path: "a", title: "A", description: "", content: "x" },
      "actor",
    );
    expect(tool.audit!(input, undefined)).toEqual({ nanobookId: "book", documentId: "d1" });
  });
});
