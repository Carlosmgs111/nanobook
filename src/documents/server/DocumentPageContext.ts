import type { Heading } from "./domain/Heading";

/** Las piezas que el autor puede elegir en una región del layout (lo arma la composición desde el registro de piezas). Misma forma que `LayoutCatalogRegion` de `layouts/pieces/layoutCatalog.ts`. */
export interface LayoutCatalogRegion {
  name: string;
  label: string;
  cardinality: "one" | "many";
  pieces: readonly { name: string; label: string }[];
}

/**
 * Lo que una página de documents sabe de la ruta y entrega a las piezas del layout (y a los bloques del
 * cuerpo): de qué libro y documento se trata y sus títulos. Las páginas de documents lo construyen una
 * vez; el layout lo trata como opaco y lo reenvía a cada pieza como su único prop, `context`. Fuera de
 * una página de documents no hay contexto y las piezas que lo necesitan no se dibujan.
 */
export interface DocumentPageContext {
  /** Slug del nanobook en la URL (`/n/<nanobookSlug>/…`). */
  nanobookSlug: string;
  /** Ruta del documento dentro del libro; `"index"` para su portada. */
  documentPath: string;
  /** Títulos del documento que se muestra; vacío si no se muestra su contenido (p. ej. protegido). */
  headings: readonly Heading[];
  /** Solo si quien mira puede escribir el documento: el libro al que los bloques editables envían sus cambios. */
  writable?: { nanobookId: string };
  /**
   * Solo la página de edición lo trae: lo que necesitan los diálogos de la edición (piezas `protection`,
   * `document-settings` y `document-layout`). `layoutCatalog` es lo que el autor puede elegir por región.
   */
  editing?: {
    nanobookId: string;
    documentId: string;
    secured: boolean;
    layoutCatalog: readonly LayoutCatalogRegion[];
  };
}
