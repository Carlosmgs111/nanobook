import type { LayoutPiece, LayoutRegions } from "../../layouts/regions";

/** Piezas que aporta `documents` al layout. La tabla de contenidos toma los títulos del `context` de la página. */
const documentsLayoutPieces: readonly LayoutPiece[] = [
  {
    region: "right-side",
    component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro",
    label: "En esta página",
  },
];

/**
 * Entrada de servidor de las piezas de documents (aparte de `browser/index.ts`, que es el código del
 * editor en el navegador).
 */
export class DocumentsLayoutModule {
  private constructor() {}

  static create(regions: LayoutRegions): DocumentsLayoutModule {
    regions.register(documentsLayoutPieces);
    return new DocumentsLayoutModule();
  }
}
