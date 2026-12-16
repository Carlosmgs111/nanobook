import { describe, expect, it, vi } from "vitest";
import { AccessCheckFailedError, createAuthorizer, Subject, type Policy } from "../../../authorization/server";
import { Document } from "../domain/Document";
import type { DocumentMetadata } from "../domain/types";
import { ViewDocuments } from "./ViewDocuments";

const date = new Date("2026-01-01");

function doc(path: string, overrides: Partial<DocumentMetadata> = {}) {
  return Document.create(
    path,
    {
      id: path,
      title: `Título ${path}`,
      description: "Texto que revela contenido",
      createdAt: date,
      updatedAt: date,
      author: "Autora",
      tags: ["privado"],
      cover: "https://cdn.test/portada.png",
      ...overrides,
    },
    "# Cuerpo",
  ).getValue();
}

/** Hace de política del dueño del nanobook: solo el usuario `owner` escribe. */
const nanobookPolicy: Policy = {
  appliesTo: ["document"],
  evaluate: async ({ action, subject }) => {
    if (action === "read") return { effect: "allow" };
    return (await subject.userId()) === "owner" ? { effect: "allow" } : { effect: "abstain" };
  },
};

function setup(documents: Document[], policies: Policy[] = [nanobookPolicy]) {
  const execute = vi.fn(async () => documents);
  const authorizer = createAuthorizer(policies);
  const authorize = vi.spyOn(authorizer, "authorize");
  return { view: new ViewDocuments({ execute }, authorizer), execute, authorize };
}

describe("ViewDocuments", () => {
  it("gives writers the full set", async () => {
    const documents = [doc("abierto"), doc("secreto", { secured: true })];
    const { view, authorize } = setup(documents);

    const result = await view.execute("book", Subject.of("owner"));

    expect(result.visibility).toBe("full");
    expect(await result.list()).toEqual(documents);
    expect(authorize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ action: "write", resource: { type: "document", id: "book/*", nanobookId: "book", attributes: { collection: true } } }),
    );
  });

  it("redacts protected documents for everyone else, keeping identity and structure", async () => {
    const open = doc("abierto");
    const { view } = setup([open, doc("secreto", { secured: true })]);

    for (const viewer of [Subject.of("lector"), Subject.anonymous()]) {
      const result = await view.execute("book", viewer);
      const [first, secret] = await result.list();

      expect(result.visibility).toBe("restricted");
      expect(first).toBe(open);
      expect(secret.getTitle()).toBe("Título secreto");
      expect(secret.getPath()).toBe("secreto");
      expect(secret.getDocumentId().getValue()).toBe("secreto");
      expect(secret.getMetadata()).toMatchObject({ secured: true });
      expect(secret.getDescription()).toBe("");
      expect(secret.getContent()).toBe("");
      expect(secret.getMetadata().tags ?? []).toEqual([]);
      expect(secret.getMetadata().cover).toBeUndefined();
      expect(secret.getMetadata().author).not.toBe("Autora");
    }
  });

  it("shows drafts to writers and hides them, with their section, from everyone else", async () => {
    const documents = [
      doc("abierto"),
      doc("borrador", { draft: true }),
      doc("guia/index", { id: "guia-index", draft: true }),
      doc("guia/intro", { id: "guia-intro" }),
      doc("guia-aparte"),
    ];
    const { view } = setup(documents);

    const owner = await view.execute("book", Subject.of("owner"));
    const reader = await view.execute("book", Subject.of("lector"));

    expect((await owner.list()).map((document) => document.getPath())).toEqual(documents.map((document) => document.getPath()));
    expect((await reader.list()).map((document) => document.getPath())).toEqual(["abierto", "guia-aparte"]);
  });

  it("gives an empty denied view to whoever cannot read the nanobook", async () => {
    const privateNanobook: Policy = {
      appliesTo: ["document"],
      evaluate: async () => ({ effect: "deny", reason: "not-found" }),
    };
    const { view, execute } = setup([doc("abierto")], [privateNanobook]);

    const result = await view.execute("book", Subject.anonymous());

    expect(result.visibility).toBe("denied");
    expect(await result.list()).toEqual([]);
    expect(execute).not.toHaveBeenCalled();
  });

  it("loads the documents only when the view is listed", async () => {
    const { view, execute } = setup([doc("abierto")]);

    const result = await view.execute("book", Subject.of("owner"));
    expect(execute).not.toHaveBeenCalled();

    await result.list();
    expect(execute).toHaveBeenCalledExactlyOnceWith("book");
  });

  it("propagates a technical failure of the access check instead of granting", async () => {
    const failing: Policy = { appliesTo: ["document"], evaluate: async () => { throw new Error("boom"); } };
    const { view, execute } = setup([doc("secreto", { secured: true })], [failing]);

    await expect(view.execute("book", Subject.of("owner"))).rejects.toBeInstanceOf(AccessCheckFailedError);
    expect(execute).not.toHaveBeenCalled();
  });
});
