import type { LayoutDeclaration } from "../../documents/server/domain/layout/DocumentLayout";
import type { LayoutPieceRegistry } from "../../layouts/pieces";

/**
 * Lo que se ve hoy en un documento: migas, navegación y tabla de contenidos. Nombra piezas de varios
 * módulos, por eso vive en la composición. Lo usan la creación de documentos y la migración.
 * Solo imports de tipo: el script de migración lo carga fuera de Astro.
 */
export const DEFAULT_DOCUMENT_LAYOUT: LayoutDeclaration = {
  "header-bottom": ["breadcrumb"],
  "left-side": ["navigation"],
  "right-side": ["toc"],
};

/** El layout por defecto sin las piezas de los módulos que no se compusieron. */
export function defaultDocumentLayout(registry: LayoutPieceRegistry): LayoutDeclaration {
  const layout: LayoutDeclaration = {};
  for (const [region, entries] of Object.entries(DEFAULT_DOCUMENT_LAYOUT)) {
    const available = entries.filter((entry) => typeof entry === "string" && registry.find(entry));
    if (available.length > 0) layout[region] = available;
  }
  return layout;
}
