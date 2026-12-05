import { describe, expect, it, vi } from "vitest";
import { AccessCheckFailedError, AccessDeniedError } from "../../../../authorization/server";
import { DocumentRevisionConflictError } from "../../../../documents/server";
import { Result } from "../../../../shared/domain/Result";
import { SheetRevisionConflictError, SheetWriteError } from "../../domain/errors";
import { DocumentModuleSpreadsheetDocuments } from "./DocumentModuleSpreadsheetDocuments";

vi.mock("../../../../shared/infrastructure/database/drizzleDatabase", () => ({ db: {} }));
vi.mock("astro:env/server", () => ({ BETTER_AUTH_SECRET: undefined }));

const stored = {
  getDocumentId: () => ({ getValue: () => "doc-1" }),
  getPath: () => "ventas",
  getTitle: () => "Ventas",
  getDescription: () => "Resumen",
  getContent: () => "cuerpo",
  getRevision: () => 4,
  getPosition: () => 2,
  getMetadata: () => ({ author: "Autora", cover: "c.png", tags: ["a"], draft: false }),
};

function setup(update: unknown = Result.ok(stored)) {
  const documents = {
    readDocumentForWrite: { execute: vi.fn().mockResolvedValue({ kind: "writable", document: stored }) },
    updateDocument: { execute: vi.fn().mockResolvedValue(update) },
  };
  return { documents, adapter: new DocumentModuleSpreadsheetDocuments(documents as never) };
}

describe("DocumentModuleSpreadsheetDocuments", () => {
  it("reads the stored document for writing, as the actor", async () => {
    const { documents, adapter } = setup();

    const document = (await adapter.read("book-a", "ventas", "writer")).getValue();

    expect(documents.readDocumentForWrite.execute).toHaveBeenCalledWith({ nanobookId: "book-a", path: "ventas", actorId: "writer" });
    expect(document).toEqual({
      id: "doc-1",
      path: "ventas",
      title: "Ventas",
      description: "Resumen",
      content: "cuerpo",
      revision: 4,
      author: "Autora",
      cover: "c.png",
      tags: ["a"],
      draft: false,
      position: 2,
    });
  });

  it("returns null when the document does not exist", async () => {
    const { documents, adapter } = setup();
    documents.readDocumentForWrite.execute.mockResolvedValue({ kind: "not-found" });

    expect((await adapter.read("book-a", "nada", "writer")).getValue()).toBeNull();
  });

  it("fails with the access error when documents denies or cannot check", async () => {
    const { documents, adapter } = setup();
    documents.readDocumentForWrite.execute.mockResolvedValueOnce({ kind: "denied", reason: "forbidden" });
    const failure = new AccessCheckFailedError(new Error("db"));

    expect((await adapter.read("book-a", "ventas", "visitor")).getError()).toBeInstanceOf(AccessDeniedError);

    documents.readDocumentForWrite.execute.mockRejectedValueOnce(failure);
    expect((await adapter.read("book-a", "ventas", "writer")).getError()).toBe(failure);
  });

  it("writes with the revision it read as the expected one", async () => {
    const { documents, adapter } = setup();
    const document = (await adapter.read("book-a", "ventas", "writer")).getValue()!;

    const result = await adapter.write("book-a", { ...document, content: "nuevo" }, "writer");

    expect(result.isSuccess).toBe(true);
    expect(documents.updateDocument.execute).toHaveBeenCalledWith(
      "book-a",
      expect.objectContaining({ id: "doc-1", path: "ventas", content: "nuevo", expectedRevision: 4 }),
      "writer",
    );
    expect(documents.updateDocument.execute.mock.calls[0][1]).not.toHaveProperty("revision");
  });

  it("maps a revision conflict, keeps access errors and wraps the rest", async () => {
    const denied = new AccessDeniedError({ effect: "deny", reason: "forbidden" });
    const cases: [unknown, unknown][] = [
      [new DocumentRevisionConflictError("doc-1", 4, 5), SheetRevisionConflictError],
      [denied, AccessDeniedError],
      [new Error("boom"), SheetWriteError],
    ];

    for (const [error, expected] of cases) {
      const { adapter } = setup(Result.fail(error));
      const document = (await adapter.read("book-a", "ventas", "writer")).getValue()!;

      const result = await adapter.write("book-a", document, "writer");

      expect(result.getError()).toBeInstanceOf(expected);
    }
  });
});
