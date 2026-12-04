import type {
  CachedNavigationGraph,
  NavigationGraphCache,
} from "../application/NavigationGraphCache";

export class InMemoryNavigationGraphCache implements NavigationGraphCache {
  /** nanobookId -> visibility -> grafo (o su construcción en curso). */
  private readonly entries = new Map<string, Map<string, Promise<CachedNavigationGraph>>>();

  getOrCreate(
    nanobookId: string,
    visibility: string,
    build: () => Promise<CachedNavigationGraph>,
  ): Promise<CachedNavigationGraph> {
    const graphs = this.entries.get(nanobookId) ?? new Map<string, Promise<CachedNavigationGraph>>();
    this.entries.set(nanobookId, graphs);
    const cached = graphs.get(visibility);
    if (cached) return cached;

    const entry = Promise.resolve().then(build);
    graphs.set(visibility, entry);
    return entry.catch((error: unknown) => {
      if (graphs.get(visibility) === entry) graphs.delete(visibility);
      throw error;
    });
  }

  async invalidate(nanobookId: string): Promise<void> {
    // Una construcción en curso deja de estar en el mapa: su resultado no se reutiliza.
    this.entries.delete(nanobookId);
  }
}
