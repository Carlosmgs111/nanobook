import { describe, expect, it, vi, type Mock } from "vitest";
import { Result } from "../../../shared/domain/Result";
import { EventBusError } from "../../../shared/domain/bus/errors";
import {
  DocumentAlreadyExistsError,
  InvalidDocumentError,
  DocumentNotFoundError,
  InvalidDocumentIdError,
  InvalidDocumentLayoutError,
} from "../domain/errors";
import type { LayoutDeclaration } from "../domain/layout/DocumentLayout";
import type { LayoutValidator } from "../domain/ports/LayoutValidator";
import { AccessCheckFailedError, AccessDeniedError } from "../../../authorization/server";
import { Document } from "../domain/Document";
import { UpdateDocument } from "./UpdateDocument";
import { allowAllAuthorizer, createEventBus, createRepository, denyAllAuthorizer, failingAuthorizer } from "./test/factories";

function stored(path: string, overrides: Record<string, unknown> = {}) {
  return Document.create(
    path,
    {
      id: `id-${path.replaceAll("/", "_")}`,
      title: "Old",
      description: "Old",
      author: "Autora",
      ownerId: "owner-1",
      secured: true,
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
      ...overrides,
    },
    "# Old",
    null,
    undefined,
    undefined,
    3,
  ).getValue();
}

const edit = (overrides = {}) => ({
  id: "id-intro",
  path: "intro",
  title: "New",
  description: "New",
  content: "# New",
  ...overrides,
});

const savedUpdates = (repository: ReturnType<typeof createRepository>) =>
  (repository.updateMany as Mock).mock.calls[0][1] as Array<{ document: Document; expectedRevision?: number }>;

describe("UpdateDocument", () => {
  describe("layout", () => {
    const repositoryWith = (layout?: LayoutDeclaration) =>
      createRepository({ getById: vi.fn().mockResolvedValue(Result.ok(stored("intro", layout ? { layout } : {}))) });
    const update = (repository: ReturnType<typeof createRepository>, input: object, validate: LayoutValidator = () => []) =>
      new UpdateDocument(repository, createEventBus(), allowAllAuthorizer(), validate).execute("book-a", edit(input), "writer");

    it("keeps the stored layout when the edit leaves it out", async () => {
      const repository = repositoryWith({ "left-side": ["navigation"] });

      await update(repository, {});

      expect(savedUpdates(repository)[0].document.getMetadata().layout).toEqual({ "left-side": ["navigation"] });
    });

    it("replaces it with the one in the edit, and an empty map clears it", async () => {
      const replaced = repositoryWith({ "left-side": ["navigation"] });
      const cleared = repositoryWith({ "left-side": ["navigation"] });

      await update(replaced, { layout: { "right-side": "toc" } });
      await update(cleared, { layout: {} });

      expect(savedUpdates(replaced)[0].document.getMetadata().layout).toEqual({ "right-side": ["toc"] });
      expect(savedUpdates(cleared)[0].document.getMetadata().layout).toEqual({});
    });

    it("keeps an unchanged stored layout that names a retired piece, without validating it", async () => {
      const retired: LayoutDeclaration = { "left-side": ["retired"], "right-side": [{ toc: { depth: 2 } }] };
      const repository = repositoryWith(retired);
      const validate = vi.fn<LayoutValidator>(() => [{ region: "left-side", name: "retired", message: "no existe" }]);

      const result = await update(repository, { layout: { "right-side": [{ toc: { depth: 2 } }], "left-side": "retired" } }, validate);

      expect(result.isSuccess).toBe(true);
      expect(validate).not.toHaveBeenCalled();
      expect(savedUpdates(repository)[0].document.getMetadata().layout).toEqual(retired);
    });

    it("still rejects a changed layout that names a retired piece", async () => {
      const repository = repositoryWith({ "left-side": ["retired"] });

      const result = await update(repository, { layout: { "left-side": ["retired", "toc"] } }, () => [
        { region: "left-side", name: "retired", message: "no existe" },
      ]);

      expect(result.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
      expect(repository.updateMany).not.toHaveBeenCalled();
    });

    it("rejects an invalid layout without saving", async () => {
      const repository = repositoryWith();

      const result = await update(repository, { layout: { "left-side": "ghost" } }, () => [
        { region: "left-side", name: "ghost", message: "no existe" },
      ]);

      expect(result.getError()).toBeInstanceOf(InvalidDocumentLayoutError);
      expect(repository.updateMany).not.toHaveBeenCalled();
    });
  });

  it("saves the edit by a writer who is not the owner, keeping server-owned fields", async () => {
    const repository = createRepository({ getById: vi.fn().mockResolvedValue(Result.ok(stored("intro"))) });
    const bus = createEventBus();
    const forged = { ...edit(), author: "forged", ownerId: "forged", secured: false } as never;

    const result = await new UpdateDocument(repository, bus, allowAllAuthorizer()).execute("book-a", forged, "writer");

    expect(result.isSuccess).toBe(true);
    expect(result.getValue().getRevision()).toBe(4);
    const [{ document }] = savedUpdates(repository);
    expect(document.getMetadata()).toMatchObject({
      title: "New",
      author: "Autora",
      ownerId: "owner-1",
      secured: true,
      createdAt: new Date("2026-01-01"),
    });
    expect((bus.publish as Mock).mock.calls.map(([event]) => [event.name, event.documentId, event.nanobookId]))
      .toEqual([["document.updated", "id-intro", "book-a"]]);
  });

  it("rejects an actor without write access before reading anything", async () => {
    const repository = createRepository();
    const bus = createEventBus();

    const result = await new UpdateDocument(repository, bus, denyAllAuthorizer()).execute("book-a", edit(), "intruder");

    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    expect(repository.getById).not.toHaveBeenCalled();
    expect(repository.updateMany).not.toHaveBeenCalled();
    expect(bus.publish).not.toHaveBeenCalled();
  });

  it("reports a technical authorizer failure without side effects", async () => {
    const repository = createRepository();
    const bus = createEventBus();

    const result = await new UpdateDocument(repository, bus, failingAuthorizer()).execute("book-a", edit(), "w");

    expect(result.getError()).toBeInstanceOf(AccessCheckFailedError);
    expect(repository.getById).not.toHaveBeenCalled();
    expect(bus.publish).not.toHaveBeenCalled();
  });

  it("authorizes before validating the document id, with write on the document resource", async () => {
    const authorizer = denyAllAuthorizer();
    const require = vi.spyOn(authorizer, "require");

    const result = await new UpdateDocument(createRepository(), createEventBus(), authorizer).execute(
      "book-a",
      edit({ id: undefined }),
      "intruder",
    );

    expect(result.getError()).toBeInstanceOf(AccessDeniedError);
    const [request] = require.mock.calls[0];
    expect(request).toMatchObject({ action: "write", resource: { type: "document", nanobookId: "book-a" } });
    expect(await request.subject.userId()).toBe("intruder");
  });

  it("requires an existing document id", async () => {
    const useCase = new UpdateDocument(createRepository(), createEventBus(), allowAllAuthorizer());

    expect((await useCase.execute("book-a", edit({ id: undefined }), "w")).getError()).toBeInstanceOf(InvalidDocumentIdError);
    expect((await useCase.execute("book-a", edit(), "w")).getError()).toBeInstanceOf(DocumentNotFoundError);
  });

  it("applies the revision the client knew only to the edited document", async () => {
    const repository = createRepository({ getById: vi.fn().mockResolvedValue(Result.ok(stored("intro"))) });

    await new UpdateDocument(repository, createEventBus(), allowAllAuthorizer()).execute("book-a", edit({ expectedRevision: 2 }), "w");

    expect(savedUpdates(repository)[0].expectedRevision).toBe(2);
  });

  it("moves an index together with its descendants and notifies each one", async () => {
    const root = stored("guide/index", { secured: false });
    const child = stored("guide/intro", { secured: false });
    const sibling = stored("other", { secured: false });
    const repository = createRepository({
      getById: vi.fn().mockResolvedValue(Result.ok(root)),
      list: vi.fn().mockResolvedValue(Result.ok([root, child, sibling])),
    });
    const bus = createEventBus();

    const result = await new UpdateDocument(repository, bus, allowAllAuthorizer()).execute(
      "book-a",
      edit({ id: "id-guide_index", path: "ref/index", expectedRevision: 3 }),
      "w",
    );

    expect(result.isSuccess).toBe(true);
    const updates = savedUpdates(repository);
    expect(updates.map(({ document }) => document.getPath())).toEqual(["ref/index", "ref/intro"]);
    expect(updates.map(({ expectedRevision }) => expectedRevision)).toEqual([3, undefined]);
    expect(bus.publish).toHaveBeenCalledTimes(2);
  });

  it("refuses a move that collides with an unrelated document", async () => {
    const root = stored("guide/index", { secured: false });
    const clash = stored("ref/index", { secured: false });
    const repository = createRepository({
      getById: vi.fn().mockResolvedValue(Result.ok(root)),
      list: vi.fn().mockResolvedValue(Result.ok([root, clash])),
    });

    const result = await new UpdateDocument(repository, createEventBus(), allowAllAuthorizer()).execute(
      "book-a",
      edit({ id: "id-guide_index", path: "ref/index" }),
      "w",
    );

    expect(result.getError()).toBeInstanceOf(DocumentAlreadyExistsError);
    expect(repository.updateMany).not.toHaveBeenCalled();
  });

  it("refuses to move a directory inside itself", async () => {
    const root = stored("guide/index", { secured: false });
    const child = stored("guide/intro", { secured: false });
    const repository = createRepository({
      getById: vi.fn().mockResolvedValue(Result.ok(root)),
      list: vi.fn().mockResolvedValue(Result.ok([root, child])),
    });

    const result = await new UpdateDocument(repository, createEventBus(), allowAllAuthorizer()).execute(
      "book-a",
      edit({ id: "id-guide_index", path: "guide/sub/index" }),
      "w",
    );

    expect(result.getError()).toBeInstanceOf(InvalidDocumentError);
    expect(repository.updateMany).not.toHaveBeenCalled();
  });

  it("propagates event bus failures", async () => {
    const repository = createRepository({ getById: vi.fn().mockResolvedValue(Result.ok(stored("intro"))) });
    const bus = createEventBus();
    bus.publish = vi.fn().mockResolvedValue(Result.fail(new EventBusError("boom")));

    const result = await new UpdateDocument(repository, bus, allowAllAuthorizer()).execute("book-a", edit(), "w");

    expect(result.getError()).toBeInstanceOf(EventBusError);
  });
});
