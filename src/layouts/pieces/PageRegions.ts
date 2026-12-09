import type { LayoutRegionName } from "./regions";
import type { PlacedLayoutPiece } from "./validateLayout";

/** Lo que el layout de una página necesita para dibujar sus regiones. */
export interface PageRegions {
  /** Lo que la página sabe de la ruta; opaco para el layout, cada pieza lo recibe como `context`. */
  readonly context: unknown;
  piecesFor(region: LayoutRegionName): readonly PlacedLayoutPiece[];
  /** Nombre del contenido de la región: el de su primera pieza que lo da. */
  labelFor(region: LayoutRegionName): string | undefined;
}

export function createPageRegions(pieces: readonly PlacedLayoutPiece[], context: unknown): PageRegions {
  return {
    context,
    piecesFor: (region) => pieces.filter((piece) => piece.region === region),
    labelFor: (region) => pieces.find((piece) => piece.region === region && piece.label)?.label,
  };
}
