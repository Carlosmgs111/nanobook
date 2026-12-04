import { getCache, type RuntimeCache } from "@vercel/functions";
import type {
  CachedNavigationGraph,
  NavigationGraphCache,
} from "../application/NavigationGraphCache";
import type { NavigationGraphSnapshot } from "../domain/types";
import { DocumentsGraph } from "./DocumentsGraph";

const CACHE_NAMESPACE = "nanobook-navigation-graph-v2";
const CACHE_TTL_SECONDS = 300;

function isNavigationGraphSnapshot(value: unknown): value is NavigationGraphSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as { nodes?: unknown; edges?: unknown };
  return Array.isArray(snapshot.nodes) && Array.isArray(snapshot.edges);
}

const keyOf = (nanobookId: string, visibility: string) => `${nanobookId}:${visibility}`;
const tagOf = (nanobookId: string) => `navigation:${nanobookId}`;

export class VercelNavigationGraphCache implements NavigationGraphCache {
  private readonly pending = new Map<string, Promise<CachedNavigationGraph>>();
  /** Sube con cada invalidación: una construcción iniciada antes no guarda su grafo. */
  private readonly generations = new Map<string, number>();

  constructor(
    private readonly runtimeCache: RuntimeCache = getCache({
      namespace: CACHE_NAMESPACE,
    }),
  ) {}

  getOrCreate(
    nanobookId: string,
    visibility: string,
    build: () => Promise<CachedNavigationGraph>,
  ): Promise<CachedNavigationGraph> {
    const key = keyOf(nanobookId, visibility);
    const pending = this.pending.get(key);
    if (pending) return pending;

    const generation = this.generationOf(nanobookId);
    const entry = (async () => {
      const cached = await this.runtimeCache.get(key);
      if (isNavigationGraphSnapshot(cached)) {
        return DocumentsGraph.fromSnapshot(cached);
      }

      const graph = await build();
      if (this.generationOf(nanobookId) === generation) {
        await this.runtimeCache.set(key, graph.toSnapshot(), {
          name: tagOf(nanobookId),
          tags: [tagOf(nanobookId)],
          ttl: CACHE_TTL_SECONDS,
        });
      }
      return graph;
    })();
    this.pending.set(key, entry);

    return entry.finally(() => {
      if (this.pending.get(key) === entry) this.pending.delete(key);
    });
  }

  async invalidate(nanobookId: string): Promise<void> {
    this.generations.set(nanobookId, this.generationOf(nanobookId) + 1);
    for (const key of this.pending.keys()) {
      if (key.startsWith(`${nanobookId}:`)) this.pending.delete(key);
    }
    await this.runtimeCache.expireTag(tagOf(nanobookId));
  }

  private generationOf(nanobookId: string): number {
    return this.generations.get(nanobookId) ?? 0;
  }
}
