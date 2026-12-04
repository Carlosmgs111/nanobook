import { describe, expect, it, vi } from "vitest";
import { AccessCheckFailedError, AccessDeniedError } from "../../../../authorization/server";
import { Document } from "../../domain/Document";
import type { ListReadableDocuments } from "../ListReadableDocuments";
import { serializeEntry } from "../dto/SerializedEntry";
import { ListDocumentsForActor } from "./ListDocumentsForActor";

function document() {
  const date = new Date("2026-01-01");
  return Document.create(
    "guia",
    { id: "guia", title: "Guía", description: "D", createdAt: date, updatedAt: date },
    "# Guía",
  ).getValue();
}

function setup(options: { allowed?: boolean; listFails?: unknown } = {}) {
  const list = {
    execute: vi.fn(async () => {
      if (options.listFails) throw options.listFails;
      return options.allowed === false
        ? { kind: "denied", reason: "forbidden" }
        : { kind: "listed", documents: [document()] };
    }),
  } as unknown as ListReadableDocuments;
  return { list, useCase: new ListDocumentsForActor(list) };
}

describe("ListDocumentsForActor", () => {
  it("sin permiso de lectura sobre el nanobook falla con la decisión de la lectura", async () => {
    const { useCase } = setup({ allowed: false });
    const result = await useCase.execute("actor", "book");
    expect(result.isSuccess).toBe(false);
    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect((result.getError() as AccessDeniedError).decision).toEqual({ effect: "deny", reason: "forbidden" });
  });

  it("con permiso devuelve los documentos serializados del actor", async () => {
    const { useCase, list } = setup();
    const result = await useCase.execute("actor", "book");
    expect(result.getValue()).toEqual([serializeEntry(document().parse())]);
    expect(list.execute).toHaveBeenCalledWith("book", { userId: "actor" });
  });

  it("propaga AccessCheckFailedError como Result.fail", async () => {
    const failure = new AccessCheckFailedError(new Error("boom"));
    const { useCase } = setup({ listFails: failure });
    const result = await useCase.execute("actor", "book");
    expect(result.getError()).toBe(failure);
  });

  it("relanza los errores inesperados", async () => {
    const { useCase } = setup({ listFails: new Error("otro") });
    await expect(useCase.execute("actor", "book")).rejects.toThrow("otro");
  });
});
