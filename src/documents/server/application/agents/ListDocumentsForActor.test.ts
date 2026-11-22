import { describe, expect, it, vi } from "vitest";
import {
  AccessCheckFailedError,
  AccessDeniedError,
  type Authorizer,
} from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import { Document } from "../../domain/Document";
import type { ListReadableDocuments } from "../ListReadableDocuments";
import { serializeEntry } from "../dto/SerializedEntry";
import { ListDocumentsForActor } from "./ListDocumentsForActor";

const denied = new AccessDeniedError({ effect: "deny", reason: "forbidden" });

function document() {
  const date = new Date("2026-01-01");
  return Document.create(
    "guia",
    { id: "guia", title: "Guía", description: "D", createdAt: date, updatedAt: date },
    "# Guía",
  ).getValue();
}

function setup(options: { allowed?: boolean; listFails?: unknown } = {}) {
  const authorizer = {
    require: vi.fn(async () => (options.allowed === false ? Result.fail(denied) : Result.ok(undefined))),
  } as unknown as Authorizer;
  const list = {
    execute: vi.fn(async () => {
      if (options.listFails) throw options.listFails;
      return [document()];
    }),
  } as unknown as ListReadableDocuments;
  return { list, authorizer, useCase: new ListDocumentsForActor(list, authorizer) };
}

describe("ListDocumentsForActor", () => {
  it("sin permiso de lectura sobre el nanobook falla y no lista", async () => {
    const { useCase, list } = setup({ allowed: false });
    const result = await useCase.execute("actor", "book");
    expect(result.isSuccess).toBe(false);
    expect(result.getError()).toBe(denied);
    expect(list.execute).not.toHaveBeenCalled();
  });

  it("con permiso devuelve los documentos serializados del actor", async () => {
    const { useCase, list, authorizer } = setup();
    const result = await useCase.execute("actor", "book");
    expect(result.getValue()).toEqual([serializeEntry(document().parse())]);
    expect(list.execute).toHaveBeenCalledWith("book", { userId: "actor" });
    expect(authorizer.require).toHaveBeenCalledWith(
      expect.objectContaining({ action: "read", resource: { type: "nanobook", id: "book" } }),
    );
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
