import { describe, expect, it } from "vitest";

import { Document } from "../../domain/Document";
import { documentResource } from "./documentAccess";

const now = new Date("2026-11-04T12:00:00.000Z");

function document(id: string, secured = true) {
  return Document.create(
    "guia",
    { id, title: id, description: "d", author: "a", ownerId: "owner-1", secured, createdAt: now, updatedAt: now },
    "# Secreto",
  ).getValue();
}

describe("documentResource", () => {
  it("construye el recurso con el id del documento, su nanobook y su marca de protección", () => {
    expect(documentResource("nb-1", document("doc-1"))).toEqual({
      type: "document",
      id: "doc-1",
      nanobookId: "nb-1",
      attributes: { secured: true },
    });
  });

  it("marca como no protegido un documento abierto", () => {
    expect(documentResource("nb-1", document("doc-1", false)).attributes).toEqual({ secured: false });
  });
});
