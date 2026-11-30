import { describe, expect, it, vi } from "vitest";
import { Result } from "../../../shared/domain/Result";
import { Document } from "../domain/Document";
import type { ContentRepository } from "../domain/ports/ContentRepository";
import { InMemoryDocumentSourceCache } from "../infraestructure/cache/InMemoryDocumentSourceCache";
import { GetDocument } from "./GetDocument";

function doc(path: string, id: string, title = id) {
  const date = new Date("2026-01-01");
  return Document.create(path, { id, title, description: title, createdAt: date, updatedAt: date }, "# " + title).getValue();
}

function setup(stored: Document | null) {
  const getByPublicPath = vi.fn().mockResolvedValue(Result.ok(stored));
  const cache = new InMemoryDocumentSourceCache();
  const getDocument = new GetDocument({ getByPublicPath } as unknown as ContentRepository, cache);
  return { getDocument, getByPublicPath, cache };
}

describe("GetDocument", () => {
  it("normalizes the URL path and returns null for missing documents", async () => {
    const { getDocument, getByPublicPath } = setup(doc("guides/index", "g"));

    expect((await getDocument.execute("book", "guides/index.md"))?.getTitle()).toBe("g");
    expect(getByPublicPath).toHaveBeenCalledWith("book", "guides");
    expect(await setup(null).getDocument.execute("book", "missing")).toBeNull();
  });

  it("serves repeated reads from the source cache until the nanobook is invalidated", async () => {
    const { getDocument, getByPublicPath, cache } = setup(doc("guide", "guide"));

    await getDocument.execute("book", "guide");
    await getDocument.execute("book", "guide");
    expect(getByPublicPath).toHaveBeenCalledTimes(1);

    await cache.invalidateNanobook("book");
    await getDocument.execute("book", "guide");
    expect(getByPublicPath).toHaveBeenCalledTimes(2);

    await getDocument.execute("other-book", "guide");
    expect(getByPublicPath).toHaveBeenCalledTimes(3);
  });
});
