import { describe, expect, it, vi } from "vitest";
import { createAuthorizer, type Policy } from "../../../authorization/server";
import { Result } from "../../../shared/domain/Result";
import { Document } from "../domain/Document";
import type { AccessGrantCodec, DocumentAccessRepository } from "../domain/access/ports";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import { DocumentPasswordPolicy } from "../infraestructure/access/DocumentPasswordPolicy";
import { GetAllDocuments } from "./GetAllDocuments";
import { ListReadableDocuments } from "./ListReadableDocuments";

function doc(id: string, secured: boolean, content: string) {
  const date = new Date("2026-01-01");
  return Document.create(id, { id, title: id, description: "Descripción", secured, createdAt: date, updatedAt: date }, content).getValue();
}

/** Hace de política del módulo dueño del nanobook: permite `read` y deja `write` solo al usuario `owner`. */
const nanobookPolicy: Policy = {
  appliesTo: ["nanobook", "document"],
  evaluate: async ({ action, subject }) => {
    if (action === "read") return { effect: "allow" };
    return (await subject.userId()) === "owner" ? { effect: "allow" } : { effect: "abstain" };
  },
};

function setup(documents: Document[], extraPolicies: Policy[] = [nanobookPolicy]) {
  const repository = { list: vi.fn().mockResolvedValue(Result.ok(documents)) } as unknown as ContentRepository;
  const accessRepository = {
    get: async (documentId: string) => Result.ok({ documentId, passwordHash: "hash", passwordVersion: 1 }),
  } as unknown as DocumentAccessRepository;
  const codec = { verify: () => false } as unknown as AccessGrantCodec;
  const authorizer = createAuthorizer([new DocumentPasswordPolicy(accessRepository, codec), ...extraPolicies]);
  const authorize = vi.spyOn(authorizer, "authorize");
  return { list: new ListReadableDocuments(new GetAllDocuments(repository), authorizer), authorize };
}

describe("ListReadableDocuments", () => {
  const open = () => doc("abierto", false, "# Abierto");
  const secret = () => doc("secreto", true, "# Secreto");

  it("authorizes the documents of the nanobook once and includes open documents without asking again", async () => {
    const docs = [open(), doc("otro", false, "# Otro")];
    const { list, authorize } = setup(docs);

    expect(await list.execute("book", { userId: "user" })).toEqual({ kind: "listed", documents: docs });
    expect(authorize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ action: "read", resource: { type: "document", id: "book/*", nanobookId: "book", attributes: { collection: true } } }),
    );
  });

  it("denies the whole list when the reader cannot read the nanobook", async () => {
    const privateNanobook: Policy = { appliesTo: ["document"], evaluate: async () => ({ effect: "deny", reason: "not-found" }) };
    const { list } = setup([open()], [nanobookPolicy, privateNanobook]);

    expect(await list.execute("book", { userId: "user" })).toEqual({ kind: "denied", reason: "not-found" });
  });

  it("returns protected documents complete to a writer", async () => {
    const docs = [open(), secret()];
    const { list, authorize } = setup(docs);

    expect(await list.execute("book", { userId: "owner" })).toEqual({ kind: "listed", documents: docs });
    expect(authorize).toHaveBeenCalledTimes(2); // el nanobook y el documento protegido; el abierto no consulta
  });

  it("redacts protected documents for readers who are not writers", async () => {
    const docs = [open(), secret()];

    for (const userId of ["user", undefined, ""]) {
      const listed = await setup(docs).list.execute("book", { userId });
      if (listed.kind !== "listed") throw new Error("unreachable");
      const result = listed.documents;
      expect(result[0]).toBe(docs[0]);
      expect(result[1].getContent()).toBe("");
      expect(result[1].getDescription()).toBe("");
      expect(result[1].getMetadata().secured).toBe(true);
    }
  });

  it("excludes the protected documents the authorizer denies", async () => {
    const deniesDocuments: Policy = {
      appliesTo: ["document"],
      // Niega cada documento protegido, no la colección.
      evaluate: async ({ resource }) =>
        resource.attributes?.collection === true ? { effect: "abstain" } : { effect: "deny", reason: "forbidden" },
    };
    const docs = [open(), secret()];

    const result = await setup(docs, [nanobookPolicy, deniesDocuments]).list.execute("book", { userId: "owner" });

    expect(result).toEqual({ kind: "listed", documents: [docs[0]] });
  });

  it("returns an empty list when the repository fails", async () => {
    const repository = { list: vi.fn().mockResolvedValue(Result.fail(new Error("db"))) } as unknown as ContentRepository;
    const authorizer = createAuthorizer([nanobookPolicy]);
    const list = new ListReadableDocuments(new GetAllDocuments(repository), authorizer);

    expect(await list.execute("book", { userId: "user" })).toEqual({ kind: "listed", documents: [] });
  });
});
