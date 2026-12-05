import { describe, expect, it, vi } from "vitest";
import { Subject } from "../../../authorization/server";
import { Document } from "../../../documents/server/domain/Document";
import { DocumentCreated } from "../../../documents/server/domain/events/DocumentCreated";
import { DocumentUpdated } from "../../../documents/server/domain/events/DocumentUpdated";
import { DocumentDeleted } from "../../../documents/server/domain/events/DocumentDeleted";
import type { DocumentModule, DocumentsVisibility } from "../../../documents/server";
import { InMemoryEventBus } from "../../../shared/infrastructure/InMemoryEventBus";
import { InMemoryNavigationGraphCache } from "../infraestructure/InMemoryNavigationGraphCache";
import { NavigationModule } from "../index";
import type { NavigationGraphCache } from "./NavigationGraphCache";

type NavigationDocuments = Pick<DocumentModule, "viewDocuments">;

function document(path: string, id: string, title = path) {
  return Document.create(
    path,
    {
      id,
      title,
      description: path,
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
    },
    "# Document"
  ).getValue();
}

/** Simula `viewDocuments`: la visibilidad la decide `visibilityOf` y `list` delega en `load`. */
function documentsOf(
  load: (nanobookId: string, visibility: DocumentsVisibility) => Promise<Document[]>,
  visibilityOf: (viewer: Subject) => Promise<DocumentsVisibility> = async () => "restricted",
) {
  const execute = vi.fn(async (nanobookId: string, viewer: Subject) => {
    const visibility = await visibilityOf(viewer);
    return { visibility, list: () => load(nanobookId, visibility) };
  });
  const documents: NavigationDocuments = { viewDocuments: { execute } as unknown as NavigationDocuments["viewDocuments"] };
  return { documents, execute };
}

const book = (id: string) => ({ id, slug: `slug-${id}`, name: `Libro ${id}` });
const viewer = Subject.anonymous();
const request = () => new Request("https://nanobook.test/n/libro");

/** Cada consulta en su propia petición: estas pruebas miran la caché del grafo, no la memoización. */
function navigate(module: NavigationModule, query: Parameters<NavigationModule["resolve"]>[1]) {
  return module.resolve(request(), query);
}

describe("NavigationModule", () => {
  it("builds links from the nanobook slug and asks documents with the viewer", async () => {
    const { documents, execute } = documentsOf(async () => [document("index", "book-a-root", "Book A")]);
    const module = await NavigationModule.create(documents, new InMemoryEventBus());

    const navigation = await navigate(module, { nanobook: book("book-a"), viewer });

    expect(navigation.getBreadcrumbs("index")[0]).toMatchObject({ title: "Book A", href: "/n/slug-book-a" });
    expect(execute).toHaveBeenCalledExactlyOnceWith("book-a", viewer);
  });

  it("reuses a built graph for repeated queries with the same visibility", async () => {
    const load = vi.fn(async () => [document("index", "book-a-root", "Book A")]);
    const { documents } = documentsOf(load);
    const module = await NavigationModule.create(documents, new InMemoryEventBus());

    await navigate(module, { nanobook: book("book-a"), viewer });
    const second = await navigate(module, { nanobook: book("book-a"), viewer });

    expect(second.getDocumentIdByPath("index")).toBe("book-a-root");
    expect(load).toHaveBeenCalledOnce();
  });

  it("keeps a separate graph per visibility decided by documents", async () => {
    const load = vi.fn(async (_id: string, visibility: DocumentsVisibility) => [
      document("index", "root", visibility === "full" ? "Completo" : "Redactado"),
    ]);
    const { documents } = documentsOf(load, async (subject) =>
      (await subject.userId()) === "owner" ? "full" : "restricted",
    );
    const module = await NavigationModule.create(documents, new InMemoryEventBus());

    const owner = await navigate(module, { nanobook: book("book-a"), viewer: Subject.of("owner") });
    const visitor = await navigate(module, { nanobook: book("book-a"), viewer: Subject.of("visitor") });

    expect(owner.getBreadcrumbs("index")[0].title).toBe("Completo");
    expect(visitor.getBreadcrumbs("index")[0].title).toBe("Redactado");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares an in-progress graph build between concurrent queries", async () => {
    let resolveDocuments: (entries: Document[]) => void;
    const pendingDocuments = new Promise<Document[]>((resolve) => {
      resolveDocuments = resolve;
    });
    const load = vi.fn(() => pendingDocuments);
    const { documents } = documentsOf(load);
    const module = await NavigationModule.create(documents, new InMemoryEventBus());

    const first = navigate(module, { nanobook: book("book-a"), viewer });
    const second = navigate(module, { nanobook: book("book-a"), viewer });

    await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
    resolveDocuments!([document("index", "book-a-root", "Book A")]);

    expect((await first).getDocumentIdByPath("index")).toBe("book-a-root");
    expect((await second).getDocumentIdByPath("index")).toBe("book-a-root");
    expect(load).toHaveBeenCalledOnce();
  });

  it.each([DocumentCreated, DocumentUpdated, DocumentDeleted])(
    "rebuilds every visibility of the affected nanobook after %s",
    async (Event) => {
      let title = "Before mutation";
      const load = vi.fn(async () => [document("index", "book-a-root", title)]);
      const { documents } = documentsOf(load, async (subject) =>
        (await subject.userId()) === "owner" ? "full" : "restricted",
      );
      const eventBus = new InMemoryEventBus();
      const module = await NavigationModule.create(documents, eventBus);

      await navigate(module, { nanobook: book("book-a"), viewer: Subject.of("owner") });
      await navigate(module, { nanobook: book("book-a"), viewer });
      title = "After mutation";
      const result = await eventBus.publish(new Event("doc-1", "book-a"));
      const owner = await navigate(module, { nanobook: book("book-a"), viewer: Subject.of("owner") });
      const visitor = await navigate(module, { nanobook: book("book-a"), viewer });

      expect(result.isSuccess).toBe(true);
      expect(owner.getBreadcrumbs("index")[0].title).toBe("After mutation");
      expect(visitor.getBreadcrumbs("index")[0].title).toBe("After mutation");
      expect(load).toHaveBeenCalledTimes(4);
    },
  );

  it("keeps other nanobooks cached when one is invalidated", async () => {
    const load = vi.fn(async (id: string) => [document("index", `${id}-root`, id)]);
    const { documents } = documentsOf(load);
    const eventBus = new InMemoryEventBus();
    const module = await NavigationModule.create(documents, eventBus);

    await navigate(module, { nanobook: book("a"), viewer });
    await navigate(module, { nanobook: book("b"), viewer });
    await eventBus.publish(new DocumentUpdated("doc", "a"));
    await navigate(module, { nanobook: book("b"), viewer });

    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps concurrent navigation queries isolated by nanobook", async () => {
    const { documents } = documentsOf(async (id) => [document("index", `${id}-root`, id)]);
    const module = await NavigationModule.create(documents, new InMemoryEventBus());
    const [a, b] = await Promise.all([
      navigate(module, { nanobook: book("a"), viewer }),
      navigate(module, { nanobook: book("b"), viewer }),
    ]);
    expect(a.getBreadcrumbs("index")[0]).toMatchObject({ title: "a", href: "/n/slug-a" });
    expect(b.getBreadcrumbs("index")[0]).toMatchObject({ title: "b", href: "/n/slug-b" });
  });

  it("builds the navigation once per request for every component that asks for it", async () => {
    const { documents, execute } = documentsOf(async () => [document("index", "book-a-root", "Book A")]);
    const module = await NavigationModule.create(documents, new InMemoryEventBus());
    const page = request();

    const [sidebar, breadcrumb, index] = await Promise.all([
      module.resolve(page, { nanobook: book("book-a"), viewer }),
      module.resolve(page, { nanobook: book("book-a"), viewer }),
      module.resolve(page, { nanobook: book("book-a"), viewer }),
    ]);

    expect(breadcrumb).toBe(sidebar);
    expect(index).toBe(sidebar);
    expect(execute).toHaveBeenCalledOnce();
  });

  it("asks documents again for another request, another viewer or another nanobook", async () => {
    const { documents, execute } = documentsOf(async (id) => [document("index", `${id}-root`, id)]);
    const module = await NavigationModule.create(documents, new InMemoryEventBus());
    const page = request();
    const other = Subject.of("other");

    await module.resolve(page, { nanobook: book("a"), viewer });
    await module.resolve(request(), { nanobook: book("a"), viewer });
    await module.resolve(page, { nanobook: book("a"), viewer: other });
    await module.resolve(page, { nanobook: book("b"), viewer });

    expect(execute).toHaveBeenCalledTimes(4);
  });

  it("logs a failure and renders an empty navigation instead of breaking the page", async () => {
    const error = new Error("authorization unavailable");
    const execute = vi.fn(async () => { throw error; });
    const documents = { viewDocuments: { execute } } as unknown as NavigationDocuments;
    const module = await NavigationModule.create(documents, new InMemoryEventBus());
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = request();

    const navigation = await module.resolve(page, { nanobook: book("book-a"), viewer });
    await module.resolve(page, { nanobook: book("book-a"), viewer });

    expect(navigation.getSidebarEntries("index")).toEqual([]);
    expect(navigation.getHref("index")).toBe("/n/slug-book-a");
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.any(String), "book-a", error);
    expect(execute).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("reports invalidation failures through the event bus", async () => {
    const failingCache: NavigationGraphCache = {
      getOrCreate: (...args) => new InMemoryNavigationGraphCache().getOrCreate(...args),
      invalidate: async () => { throw new Error("unavailable"); },
    };
    const { documents } = documentsOf(async () => []);
    const bus = new InMemoryEventBus();
    await NavigationModule.create(documents, bus, failingCache);
    expect((await bus.publish(new DocumentUpdated("doc", "book"))).isSuccess).toBe(false);
  });
});
