import { describe, expect, it, vi } from "vitest";
import { AccessCheckFailedError, AccessDeniedError } from "../../../../authorization/server";
import { Document } from "../../domain/Document";
import { DocumentNotFoundError } from "../../domain/errors";
import type { ReadDocument, ReadDocumentResult } from "../ReadDocument";
import { serializeEntry } from "../dto/SerializedEntry";
import { ReadDocumentForActor } from "./ReadDocumentForActor";

function document() {
  const date = new Date("2026-01-01");
  return Document.create(
    "guia",
    { id: "guia", title: "Guía", description: "D", createdAt: date, updatedAt: date },
    "# Guía",
  ).getValue();
}

function setup(read: ReadDocumentResult | Error) {
  const readDocument = {
    execute: vi.fn(async () => {
      if (read instanceof Error) throw read;
      return read;
    }),
  } as unknown as ReadDocument;
  return { readDocument, useCase: new ReadDocumentForActor(readDocument) };
}

describe("ReadDocumentForActor", () => {
  it("sin permiso de lectura sobre el nanobook falla con el motivo de la decisión", async () => {
    const { useCase } = setup({ kind: "denied", reason: "not-found" });
    const result = await useCase.execute("actor", "book", "guia");
    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect((result.getError() as AccessDeniedError).decision).toEqual({ effect: "deny", reason: "not-found" });
  });

  it("not-found se convierte en DocumentNotFoundError(path)", async () => {
    const { useCase } = setup({ kind: "not-found" });
    const result = await useCase.execute("actor", "book", "guia");
    expect(result.getError()).toBeInstanceOf(DocumentNotFoundError);
    expect((result.getError() as DocumentNotFoundError).documentId).toBe("guia");
  });

  it("un desafío de contraseña es un acceso prohibido", async () => {
    const { useCase } = setup({ kind: "challenge" } as ReadDocumentResult);
    const result = await useCase.execute("actor", "book", "guia");
    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect((result.getError() as AccessDeniedError).decision).toEqual({ effect: "deny", reason: "forbidden" });
  });

  it("permitido devuelve la entrada serializada y lee como el actor sin grant", async () => {
    const { useCase, readDocument } = setup({ kind: "allowed", document: document() } as ReadDocumentResult);
    const result = await useCase.execute("actor", "book", "guia");
    expect(result.getValue()).toEqual(serializeEntry(document().parse()));
    const call = (readDocument.execute as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call).toMatchObject({ nanobookId: "book", path: "guia" });
    expect(await call.viewer.userId()).toBe("actor");
    expect(call.viewer.grantFor("x")).toBeUndefined();
  });

  it("propaga AccessCheckFailedError como Result.fail", async () => {
    const failure = new AccessCheckFailedError(new Error("boom"));
    const { useCase } = setup(failure);
    expect((await useCase.execute("actor", "book", "guia")).getError()).toBe(failure);
  });

  it("relanza los errores inesperados", async () => {
    const { useCase } = setup(new Error("otro"));
    await expect(useCase.execute("actor", "book", "guia")).rejects.toThrow("otro");
  });
});
