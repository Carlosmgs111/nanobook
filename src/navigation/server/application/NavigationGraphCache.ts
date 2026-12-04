import type {
  DocumentsGraph,
  NavigationGraphSnapshot,
} from "../domain/types";

export interface CachedNavigationGraph extends DocumentsGraph {
  toSnapshot(): NavigationGraphSnapshot;
}

/**
 * Grafos de navegación por nanobook y por visibilidad. `visibility` es opaca para navigation: la
 * decide documents (`DocumentsView.visibility`) y aquí solo separa grafos con contenido distinto.
 */
export interface NavigationGraphCache {
  getOrCreate(
    nanobookId: string,
    visibility: string,
    build: () => Promise<CachedNavigationGraph>,
  ): Promise<CachedNavigationGraph>;
  /** Descarta todos los grafos del nanobook; la siguiente consulta los reconstruye. */
  invalidate(nanobookId: string): Promise<void>;
}
