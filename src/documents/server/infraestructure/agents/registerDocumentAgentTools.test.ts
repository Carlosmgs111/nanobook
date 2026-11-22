import { describe, expect, it, vi } from "vitest";
import { AccessDeniedError, createAuthorizer } from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import type {
  AgentErrorMapper,
  AgentToolDecoration,
  AgentToolDefinition,
  AgentToolRegistry,
} from "../../../../shared/server/agents/AgentToolRegistry";
import { ListDocumentsForActor } from "../../application/agents/ListDocumentsForActor";
import { ReadDocumentForActor } from "../../application/agents/ReadDocumentForActor";
import { CreateDocument } from "../../application/CreateDocument";
import { UpdateDocument } from "../../application/UpdateDocument";
import { Document } from "../../domain/Document";
import {
  DocumentAlreadyExistsError,
  DocumentNotFoundError,
  DocumentRevisionConflictError,
  ParentNotFoundError,
} from "../../domain/errors";
import { registerDocumentAgentTools, type DocumentAgentToolDeps } from "./registerDocumentAgentTools";

type AnyTool = AgentToolDefinition<any, any>;

function fakeRegistry() {
  const tools = new Map<string, AnyTool>();
  const mappers: AgentErrorMapper[] = [];
  const decorations: AgentToolDecoration[] = [];
  const registry: AgentToolRegistry = {
    define: (tool) => void tools.set(tool.name, tool as AnyTool),
    mapErrors: (mapper) => void mappers.push(mapper),
    decorate: (decoration) => void decorations.push(decoration),
  };
  return { tools, mappers, decorations, registry };
}

/** Casos de uso reales con política falsa `evaluate` y repositorio/lecturas dobles. */
function setup(options: { allowed?: boolean } = {}) {
  const { tools, mappers, decorations, registry } = fakeRegistry();
  const authorizer = createAuthorizer([
    {
      appliesTo: ["nanobook", "document"],
      evaluate: async () =>
        options.allowed === false ? { effect: "deny", reason: "forbidden" } : { effect: "allow" },
    } as never,
  ]);
  const listReadable = { execute: vi.fn(async () => []) };
  const read = { execute: vi.fn(async () => ({ kind: "not-found" as const })) };
  const repository = { getByPath: vi.fn(async () => Result.ok(undefined)), getById: vi.fn() };
  const eventBus = { publish: vi.fn(), subscribe: vi.fn() };
  registerDocumentAgentTools(registry, {
    listDocuments: new ListDocumentsForActor(listReadable as never, authorizer),
    readDocument: new ReadDocumentForActor(read as never, authorizer),
    createDocument: new CreateDocument(repository as never, eventBus as never, authorizer),
    updateDocument: new UpdateDocument(repository as never, eventBus as never, authorizer),
  });
  return { tools, mappers, decorations, listReadable, read, repository };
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

  it("list_documents y get_document sin acceso no llegan a la lectura", async () => {
    const { tools, listReadable, read } = setup({ allowed: false });
    const listed = await tools.get("list_documents")!.handler({ actor, input: { nanobookId: "book" } });
    const got = await tools.get("get_document")!.handler({ actor, input: { nanobookId: "book", path: "a" } });
    expect(listed.getError()).toBeInstanceOf(AccessDeniedError);
    expect(got.getError()).toBeInstanceOf(AccessDeniedError);
    expect(listReadable.execute).not.toHaveBeenCalled();
    expect(read.execute).not.toHaveBeenCalled();
  });

  it("get_document de un path inexistente falla con DocumentNotFoundError", async () => {
    const { tools } = setup();
    const result = await tools.get("get_document")!.handler({ actor, input: { nanobookId: "book", path: "a" } });
    expect(result.getError()).toBeInstanceOf(DocumentNotFoundError);
  });

  it("create_document rechaza sin permiso de escritura (lo autoriza el caso de uso)", async () => {
    const { tools, repository } = setup({ allowed: false });
    const result = await tools.get("create_document")!.handler({
      actor,
      input: { nanobookId: "book", path: "a", title: "A", description: "", content: "x" },
    });
    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect(repository.getByPath).not.toHaveBeenCalled();
  });

  it("update_document rechaza sin permiso de escritura (lo autoriza el caso de uso)", async () => {
    const { tools, repository } = setup({ allowed: false });
    const result = await tools.get("update_document")!.handler({
      actor,
      input: { nanobookId: "book", id: "a", path: "a", title: "A", description: "", content: "x" },
    });
    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect(repository.getByPath).not.toHaveBeenCalled();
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
    await tool.handler({ actor, input });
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
    expect(tool.audit!(input, document)).toEqual({
      nanobookId: "book",
      documentId: document.getDocumentId().getValue(),
    });
  });

  it("update_document separa el nanobook y audita el id del documento", async () => {
    const { tools, deps } = setupWithDoubles();
    deps.updateDocument.execute.mockResolvedValue(Result.ok("x"));
    const tool = tools.get("update_document")!;
    const input = { nanobookId: "book", id: "d1", path: "a", title: "A", description: "", content: "x" };
    await tool.handler({ actor, input });
    expect(deps.updateDocument.execute).toHaveBeenCalledWith(
      "book",
      { id: "d1", path: "a", title: "A", description: "", content: "x" },
      "actor",
    );
    expect(tool.audit!(input, undefined)).toEqual({ nanobookId: "book", documentId: "d1" });
  });

  it("mapea 404 y 409 e ignora otros errores", () => {
    const { mappers } = setup();
    const map = mappers[0];
    for (const error of [new DocumentNotFoundError("a"), new ParentNotFoundError("p")]) {
      expect(map(error)).toEqual({ code: 404, error: error.message });
    }
    for (const error of [new DocumentAlreadyExistsError("a"), new DocumentRevisionConflictError("a", 1, 2)]) {
      expect(map(error)).toEqual({ code: 409, error: error.message });
    }
    expect(map(new Error("otro"))).toBeUndefined();
  });

  describe("aviso de cuerpo escrito en un índice", () => {
    function indexDecoration() {
      const { decorations } = setup();
      expect(decorations).toHaveLength(1);
      return decorations[0];
    }

    it("decora create_document y update_document", () => {
      expect(indexDecoration().tools).toEqual(["create_document", "update_document"]);
    });

    it("avisa si el contenido enviado a un índice tiene cuerpo", () => {
      const { notes } = indexDecoration();
      const warning = notes({ path: "index", content: "# Título\n\nTexto que nadie verá." });
      expect(warning).toContain("Aviso: «index» es un documento índice.");
      expect(warning).toContain("create_document");
      expect(warning).toContain("resumen");
      expect(notes({ path: "finanzas/index", content: "# Finanzas\n\nIntroducción" })).toContain("«finanzas/index»");
      expect(notes({ path: "/Finanzas/Index.md", content: "# F\n\nTexto" })).toContain("«/Finanzas/Index.md»");
    });

    it("trata como cuerpo cualquier cosa distinta del título de primer nivel", () => {
      const { notes } = indexDecoration();
      expect(notes({ path: "index", content: "# T\n\n- [Resumen](./resumen)" })).toBeDefined();
      expect(notes({ path: "index", content: "# T\n\n## Sección" })).toBeDefined();
    });

    it("no avisa si solo hay título y líneas en blanco", () => {
      const { notes } = indexDecoration();
      expect(notes({ path: "index", content: "# Mi nanobook\n" })).toBeUndefined();
      expect(notes({ path: "index", content: "" })).toBeUndefined();
      expect(notes({ path: "index", content: "\n\n# Solo título\n\n" })).toBeUndefined();
    });

    it("no avisa en documentos que no son índice", () => {
      const { notes } = indexDecoration();
      expect(notes({ path: "resumen", content: "# R\n\nTexto" })).toBeUndefined();
      expect(notes({ path: "indexacion", content: "# R\n\nTexto" })).toBeUndefined();
      expect(notes({ path: "notas/reindex", content: "# R\n\nTexto" })).toBeUndefined();
    });

    it("no avisa con un path vacío, inválido o ausente", () => {
      const { notes } = indexDecoration();
      expect(notes({ path: "", content: "texto" })).toBeUndefined();
      expect(notes({ path: "ruta no válida/index", content: "texto" })).toBeUndefined();
      expect(notes({ content: "texto" })).toBeUndefined();
    });
  });
});
