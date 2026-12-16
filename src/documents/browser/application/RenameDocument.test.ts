import { describe, expect, it, vi } from "vitest";
import { Result } from "../../../shared/domain/Result";
import { RenameDocument } from "./RenameDocument";
import { SessionStorageDocumentStorage } from "../infraestructure/storage/SessionStorageDocumentStorage";
import { EditionWriterError } from "../domain/errors";
import { buildSerializedEntry, FakeStorage } from "./test/factories";

function setup() {
  const staged = buildSerializedEntry({ documentId: "doc-guides", path: "guides/index", isIndex: true });
  const storage = new SessionStorageDocumentStorage(new FakeStorage());
  storage.saveStagedDocument(staged.documentId, staged);
  return { storage, staged };
}

describe("RenameDocument", () => {
  it("renombra conservando la identidad y actualiza staged y confirmado", async () => {
    const { storage, staged } = setup();
    // El servidor responde con la entrada ya derivada del path nuevo.
    const fromServer = { ...staged, path: "reference/index", slug: "reference", parentPath: "index", revision: 2 };
    const writer = { updateDocument: vi.fn().mockResolvedValue(Result.ok(fromServer)) };

    const result = await new RenameDocument(storage, writer as never).execute(
      staged.documentId,
      "reference/index"
    );

    const renamed = result.getValue();
    expect(writer.updateDocument).toHaveBeenCalledWith("doc-guides", expect.objectContaining({ path: "reference/index" }));
    expect(renamed).toEqual(fromServer);
    expect(storage.loadStagedDocument("doc-guides").getValue()).toEqual(renamed);
    expect(storage.loadConfirmedDocument("doc-guides").getValue()).toEqual(renamed);
  });

  it("guarda la revisión que devuelve el servidor para que el siguiente cambio no choque", async () => {
    const { storage, staged } = setup();
    const writer = {
      updateDocument: vi
        .fn()
        .mockImplementation(async (_id, doc) => Result.ok({ ...doc, revision: 2 })),
    };

    const result = await new RenameDocument(storage, writer as never).execute(
      staged.documentId,
      "reference/index"
    );

    expect(result.getValue().revision).toBe(2);
    expect(storage.loadStagedDocument("doc-guides").getValue()?.revision).toBe(2);
    expect(storage.loadConfirmedDocument("doc-guides").getValue()?.revision).toBe(2);
  });

  it("rechaza rutas inválidas sin escribir", async () => {
    const { storage, staged } = setup();
    const writer = { updateDocument: vi.fn() };

    const result = await new RenameDocument(storage, writer as never).execute(staged.documentId, "../outside");

    expect(result.isSuccess).toBe(false);
    expect(writer.updateDocument).not.toHaveBeenCalled();
  });

  it("no toca el estado local si el servidor rechaza (403)", async () => {
    const { storage, staged } = setup();
    const writer = {
      updateDocument: vi.fn().mockResolvedValue(Result.fail(new EditionWriterError("sin permiso", { status: 403 }))),
    };

    const result = await new RenameDocument(storage, writer as never).execute(staged.documentId, "renamed");

    expect(result.isSuccess).toBe(false);
    expect(storage.loadStagedDocument(staged.documentId).getValue()).toEqual(staged);
  });
});
