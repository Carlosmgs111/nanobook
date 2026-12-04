import type { RuntimeCache } from "@vercel/functions";
import { describe, expect, it, vi } from "vitest";
import { Document } from "../../../documents/server/domain/Document";
import { DocumentsGraph } from "./DocumentsGraph";
import { VercelNavigationGraphCache } from "./VercelNavigationGraphCache";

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
    "# Document",
  ).getValue();
}

/** Runtime Cache en memoria con expiración por tag, compartible entre "instancias". */
function runtimeCache(initial: Record<string, unknown> = {}): RuntimeCache & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>(Object.entries(initial));
  const tags = new Map<string, string[]>();
  return {
    store,
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: unknown, options?: { tags?: string[] }) => {
      store.set(key, value);
      tags.set(key, options?.tags ?? []);
    }),
    delete: vi.fn(async (key: string) => {
      store.delete(key);
    }),
    expireTag: vi.fn(async (tag: string | string[]) => {
      const expired = Array.isArray(tag) ? tag : [tag];
      for (const [key, keyTags] of tags) {
        if (keyTags.some((keyTag) => expired.includes(keyTag))) store.delete(key);
      }
    }),
  };
}

const graphTitled = (title: string) => new DocumentsGraph([document("index", "book-a-root", title)]);

describe("VercelNavigationGraphCache", () => {
  it("restores a cached graph without loading documents again", async () => {
    const cache = runtimeCache({ "book-a:restricted": graphTitled("Cached").toSnapshot() });
    const build = vi.fn(async () => new DocumentsGraph([]));

    const graph = await new VercelNavigationGraphCache(cache).getOrCreate("book-a", "restricted", build);

    expect(graph.getNodeByPath("index")?.title).toBe("Cached");
    expect(build).not.toHaveBeenCalled();
  });

  it("stores a built graph per nanobook and visibility, tagged by nanobook", async () => {
    const cache = runtimeCache();
    const graph = graphTitled("Built");

    await new VercelNavigationGraphCache(cache).getOrCreate("book-a", "full", async () => graph);

    expect(cache.set).toHaveBeenCalledWith(
      "book-a:full",
      graph.toSnapshot(),
      expect.objectContaining({ tags: ["navigation:book-a"] }),
    );
  });

  it("does not mix graphs of different visibilities", async () => {
    const cache = runtimeCache({ "book-a:full": graphTitled("Full").toSnapshot() });

    const graph = await new VercelNavigationGraphCache(cache).getOrCreate(
      "book-a",
      "restricted",
      async () => graphTitled("Restricted"),
    );

    expect(graph.getNodeByPath("index")?.title).toBe("Restricted");
  });

  it("expires every visibility of the nanobook when invalidated, across instances", async () => {
    const cache = runtimeCache();
    const first = new VercelNavigationGraphCache(cache);
    const second = new VercelNavigationGraphCache(cache);
    await first.getOrCreate("book-a", "full", async () => graphTitled("Old"));
    await first.getOrCreate("book-a", "restricted", async () => graphTitled("Old"));

    await second.invalidate("book-a");

    expect(cache.expireTag).toHaveBeenCalledWith("navigation:book-a");
    expect(cache.store.size).toBe(0);
    const graph = await first.getOrCreate("book-a", "full", async () => graphTitled("Fresh"));
    expect(graph.getNodeByPath("index")?.title).toBe("Fresh");
  });

  it("does not store a graph whose build started before an invalidation", async () => {
    const cache = runtimeCache();
    const navigationCache = new VercelNavigationGraphCache(cache);
    let finishBuild: (graph: DocumentsGraph) => void;
    const stale = navigationCache.getOrCreate(
      "book-a",
      "full",
      () => new Promise<DocumentsGraph>((resolve) => { finishBuild = resolve; }),
    );

    await vi.waitFor(() => expect(cache.get).toHaveBeenCalled());
    await navigationCache.invalidate("book-a");
    finishBuild!(graphTitled("Stale"));
    await stale;

    expect(cache.set).not.toHaveBeenCalled();
    const graph = await navigationCache.getOrCreate("book-a", "full", async () => graphTitled("Fresh"));
    expect(graph.getNodeByPath("index")?.title).toBe("Fresh");
  });
});
